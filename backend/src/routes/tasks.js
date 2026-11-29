import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceRole } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { recordActivity } from '../services/activity.js';
import { createNotification, getActorContactSummary } from '../services/notifications.js';
import { getCached, setCached, invalidateCachePrefix } from '../config/redis.js';

const router = Router({ mergeParams: true });
router.use(authenticate);

const statusEnum = z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']);
const priorityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

const listTasksQuerySchema = z.object({
  projectId: z.string().optional(),
  status: statusEnum.optional(),
  priority: priorityEnum.optional(),
  assigneeId: z.string().optional(),
  parentId: z.string().optional(),
  q: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(50),
});

const createTaskSchema = z.object({
  projectId: z.string(),
  parentId: z.string().optional(),
  title: z.string().min(1).max(300),
  description: z.string().max(20000).optional(),
  status: statusEnum.default('TODO'),
  priority: priorityEnum.default('MEDIUM'),
  assigneeId: z.string().nullable().optional(),
  deadline: z.string().datetime().nullable().optional(),
  labelIds: z.array(z.string()).optional(),
  position: z.number().optional(),
});

const updateTaskSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(20000).nullable().optional(),
  status: statusEnum.optional(),
  priority: priorityEnum.optional(),
  assigneeId: z.string().nullable().optional(),
  deadline: z.string().datetime().nullable().optional(),
  position: z.number().optional(),
  labelIds: z.array(z.string()).optional(),
});

const createCommentSchema = z.object({
  body: z.string().min(1).max(10000),
});

const taskInclude = {
  project: { select: { id: true, key: true, name: true, color: true } },
  assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
  creator: { select: { id: true, name: true, email: true, avatarUrl: true } },
  labels: { include: { label: true } },
  _count: { select: { subTasks: true, comments: true } },
};

router.get(
  '/',
  requireWorkspaceRole('VIEWER'),
  validateQuery(listTasksQuerySchema),
  async (req, res, next) => {
    try {
      const query = req.query;
      const cacheKey = `ws:${req.workspaceId}:tasks:${JSON.stringify(query)}`;
      const cached = await getCached(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const where = {
        workspaceId: req.workspaceId,
        ...(query.projectId ? { projectId: query.projectId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.priority ? { priority: query.priority } : {}),
        ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
        ...(query.parentId ? { parentId: query.parentId } : { parentId: null }),
        ...(query.q
          ? {
              OR: [
                { title: { contains: query.q, mode: 'insensitive' } },
                { description: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      };

      const rows = await prisma.task.findMany({
        where,
        include: taskInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      });

      const hasMore = rows.length > query.limit;
      const tasks = hasMore ? rows.slice(0, query.limit) : rows;
      const nextCursor = hasMore ? tasks[tasks.length - 1].id : null;

      const payload = { tasks, nextCursor };
      await setCached(cacheKey, payload, 15);
      res.json(payload);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/',
  requireWorkspaceRole('MEMBER'),
  validateBody(createTaskSchema),
  async (req, res, next) => {
    try {
      const data = req.body;

      const project = await prisma.project.findFirst({
        where: { id: data.projectId, workspaceId: req.workspaceId },
      });
      if (!project) {
        res.status(404).json({ error: 'Project not found in workspace' });
        return;
      }

      const task = await prisma.$transaction(async (tx) => {
        const lastTask = await tx.task.findFirst({
          where: { projectId: data.projectId },
          orderBy: { number: 'desc' },
          select: { number: true },
        });
        const nextNumber = (lastTask?.number ?? 0) + 1;

        const created = await tx.task.create({
          data: {
            workspaceId: req.workspaceId,
            projectId: data.projectId,
            parentId: data.parentId,
            number: nextNumber,
            title: data.title,
            description: data.description,
            status: data.status,
            priority: data.priority,
            assigneeId: data.assigneeId ?? undefined,
            creatorId: req.user.userId,
            deadline: data.deadline ? new Date(data.deadline) : undefined,
            position: data.position ?? nextNumber * 1000,
            labels: data.labelIds?.length
              ? { createMany: { data: data.labelIds.map((labelId) => ({ labelId })) } }
              : undefined,
          },
          include: taskInclude,
        });

        await tx.activityLog.create({
          data: {
            workspaceId: req.workspaceId,
            taskId: created.id,
            actorId: req.user.userId,
            action: 'TASK_CREATED',
            metadata: { title: created.title, status: created.status, priority: created.priority },
          },
        });

        return created;
      });

      await invalidateCachePrefix(`ws:${req.workspaceId}:tasks:`);
      await invalidateCachePrefix(`ws:${req.workspaceId}:projects`);

      if (task.assigneeId && task.assigneeId !== req.user.userId) {
        const [actor, membership] = await Promise.all([
          getActorContactSummary(req.workspaceId, req.user.userId),
          prisma.workspaceMember.findUnique({
            where: { workspaceId_userId: { workspaceId: req.workspaceId, userId: task.assigneeId } },
            select: { role: true },
          }),
        ]);
        await createNotification({
          workspaceId: req.workspaceId,
          userId: task.assigneeId,
          title: `Assigned to ${project.key}-${task.number}: ${task.title}`,
          body: `${actor.name} (${actor.contactLine}) assigned you to task "${task.title}" (${project.key}-${task.number}) as Assignee (${membership?.role || 'MEMBER'}).`,
          link: `/tasks/${task.id}`,
        });
      }

      res.status(201).json({ task });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:taskId', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const taskId = req.params.taskId;
    const task = await prisma.task.findFirst({
      where: { id: taskId, workspaceId: req.workspaceId },
      include: {
        ...taskInclude,
        subTasks: {
          include: {
            assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
            labels: { include: { label: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        comments: {
          include: { author: { select: { id: true, name: true, email: true, avatarUrl: true } } },
          orderBy: { createdAt: 'asc' },
        },
        activities: {
          include: { actor: { select: { id: true, name: true, email: true, avatarUrl: true } } },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    res.json({ task });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:taskId',
  requireWorkspaceRole('MEMBER'),
  validateBody(updateTaskSchema),
  async (req, res, next) => {
    try {
      const taskId = req.params.taskId;
      const body = req.body;

      const existing = await prisma.task.findFirst({
        where: { id: taskId, workspaceId: req.workspaceId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        if (body.labelIds !== undefined) {
          await tx.taskLabel.deleteMany({ where: { taskId } });
          if (body.labelIds.length > 0) {
            await tx.taskLabel.createMany({
              data: body.labelIds.map((labelId) => ({ taskId, labelId })),
            });
          }
        }

        const task = await tx.task.update({
          where: { id: taskId },
          data: {
            ...(body.title !== undefined ? { title: body.title } : {}),
            ...(body.description !== undefined ? { description: body.description } : {}),
            ...(body.status !== undefined ? { status: body.status } : {}),
            ...(body.priority !== undefined ? { priority: body.priority } : {}),
            ...(body.assigneeId !== undefined ? { assigneeId: body.assigneeId } : {}),
            ...(body.deadline !== undefined
              ? { deadline: body.deadline ? new Date(body.deadline) : null }
              : {}),
            ...(body.position !== undefined ? { position: body.position } : {}),
          },
          include: taskInclude,
        });

        const changes = {};
        if (body.status && body.status !== existing.status) {
          changes.status = { from: existing.status, to: body.status };
        }
        if (body.priority && body.priority !== existing.priority) {
          changes.priority = { from: existing.priority, to: body.priority };
        }
        if (body.assigneeId !== undefined && body.assigneeId !== existing.assigneeId) {
          changes.assigneeId = { from: existing.assigneeId, to: body.assigneeId };
        }

        await tx.activityLog.create({
          data: {
            workspaceId: req.workspaceId,
            taskId,
            actorId: req.user.userId,
            action: Object.keys(changes).length > 0 ? 'TASK_UPDATED' : 'TASK_EDITED',
            metadata: changes,
          },
        });

        return task;
      });

      await invalidateCachePrefix(`ws:${req.workspaceId}:tasks:`);

      if (
        body.assigneeId &&
        body.assigneeId !== existing.assigneeId &&
        body.assigneeId !== req.user.userId
      ) {
        const [actor, membership] = await Promise.all([
          getActorContactSummary(req.workspaceId, req.user.userId),
          prisma.workspaceMember.findUnique({
            where: { workspaceId_userId: { workspaceId: req.workspaceId, userId: body.assigneeId } },
            select: { role: true },
          }),
        ]);
        await createNotification({
          workspaceId: req.workspaceId,
          userId: body.assigneeId,
          title: `Assigned to ${updated.project.key}-${updated.number}: ${updated.title}`,
          body: `${actor.name} (${actor.contactLine}) assigned you to task "${updated.title}" (${updated.project.key}-${updated.number}) as Assignee (${membership?.role || 'MEMBER'}).`,
          link: `/tasks/${updated.id}`,
        });
      }

      res.json({ task: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:taskId', requireWorkspaceRole('MEMBER'), async (req, res, next) => {
  try {
    const taskId = req.params.taskId;
    const existing = await prisma.task.findFirst({
      where: { id: taskId, workspaceId: req.workspaceId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    await prisma.task.delete({ where: { id: taskId } });
    await invalidateCachePrefix(`ws:${req.workspaceId}:tasks:`);
    await invalidateCachePrefix(`ws:${req.workspaceId}:projects`);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:taskId/comments',
  requireWorkspaceRole('MEMBER'),
  validateBody(createCommentSchema),
  async (req, res, next) => {
    try {
      const taskId = req.params.taskId;
      const task = await prisma.task.findFirst({
        where: { id: taskId, workspaceId: req.workspaceId },
      });
      if (!task) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }

      const comment = await prisma.comment.create({
        data: {
          taskId,
          authorId: req.user.userId,
          body: req.body.body,
        },
        include: {
          author: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
      });

      await recordActivity({
        workspaceId: req.workspaceId,
        taskId,
        actorId: req.user.userId,
        action: 'COMMENT_ADDED',
        metadata: { commentId: comment.id },
      });

      const notifyUserId =
        task.assigneeId && task.assigneeId !== req.user.userId
          ? task.assigneeId
          : task.creatorId !== req.user.userId
            ? task.creatorId
            : null;
      if (notifyUserId) {
        const actor = await getActorContactSummary(req.workspaceId, req.user.userId);
        await createNotification({
          workspaceId: req.workspaceId,
          userId: notifyUserId,
          title: `New comment on "${task.title}"`,
          body: `${actor.name} (${actor.contactLine}) commented: "${req.body.body.slice(0, 120)}"`,
          link: `/tasks/${task.id}`,
        });
      }

      res.status(201).json({ comment });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
