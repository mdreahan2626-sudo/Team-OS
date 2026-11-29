import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router({ mergeParams: true });
router.use(authenticate);

const createEventSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  location: z.string().max(200).optional(),
  allDay: z.boolean().default(false),
});

router.get('/', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const [events, taskDeadlines] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: { workspaceId: req.workspaceId },
        include: { creator: { select: { id: true, name: true, email: true } } },
        orderBy: { startAt: 'asc' },
        take: 200,
      }),
      prisma.task.findMany({
        where: { workspaceId: req.workspaceId, deadline: { not: null }, status: { not: 'DONE' } },
        include: { project: { select: { key: true } }, assignee: { select: { name: true } } },
        orderBy: { deadline: 'asc' },
        take: 100,
      }),
    ]);

    res.json({
      events,
      taskDeadlines: taskDeadlines.map((t) => ({
        id: t.id,
        key: `${t.project.key}-${t.number}`,
        title: t.title,
        deadline: t.deadline,
        priority: t.priority,
        assignee: t.assignee?.name || 'Unassigned',
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireWorkspaceRole('MEMBER'),
  validateBody(createEventSchema),
  async (req, res, next) => {
    try {
      const event = await prisma.calendarEvent.create({
        data: {
          workspaceId: req.workspaceId,
          creatorId: req.user.userId,
          title: req.body.title,
          description: req.body.description || null,
          startAt: new Date(req.body.startAt),
          endAt: new Date(req.body.endAt),
          location: req.body.location || null,
          allDay: req.body.allDay,
        },
        include: { creator: { select: { id: true, name: true, email: true } } },
      });
      res.status(201).json({ event });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:eventId', requireWorkspaceRole('MEMBER'), async (req, res, next) => {
  try {
    await prisma.calendarEvent.deleteMany({
      where: { id: req.params.eventId, workspaceId: req.workspaceId },
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
