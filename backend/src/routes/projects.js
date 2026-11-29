import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { getCached, setCached, invalidateCachePrefix } from '../config/redis.js';

const router = Router({ mergeParams: true });
router.use(authenticate);

const createProjectSchema = z.object({
  key: z.string().min(2).max(10).transform((s) => s.toUpperCase()),
  name: z.string().min(2).max(100),
  description: z.string().max(1000).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#6366f1'),
});

const updateProjectSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(1000).nullable().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

router.get('/', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const cacheKey = `ws:${req.workspaceId}:projects`;
    const cached = await getCached(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const projects = await prisma.project.findMany({
      where: { workspaceId: req.workspaceId },
      include: {
        _count: { select: { tasks: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const payload = { projects };
    await setCached(cacheKey, payload, 30);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireWorkspaceRole('MEMBER'),
  validateBody(createProjectSchema),
  async (req, res, next) => {
    try {
      const existing = await prisma.project.findUnique({
        where: { workspaceId_key: { workspaceId: req.workspaceId, key: req.body.key } },
      });
      if (existing) {
        res.status(409).json({ error: `Project key "${req.body.key}" already exists` });
        return;
      }

      const project = await prisma.project.create({
        data: {
          workspaceId: req.workspaceId,
          key: req.body.key,
          name: req.body.name,
          description: req.body.description,
          color: req.body.color,
        },
        include: { _count: { select: { tasks: true } } },
      });

      await invalidateCachePrefix(`ws:${req.workspaceId}:projects`);
      res.status(201).json({ project });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:projectId',
  requireWorkspaceRole('MEMBER'),
  validateBody(updateProjectSchema),
  async (req, res, next) => {
    try {
      const projectId = req.params.projectId;
      const project = await prisma.project.update({
        where: { id: projectId, workspaceId: req.workspaceId },
        data: req.body,
      });
      await invalidateCachePrefix(`ws:${req.workspaceId}:projects`);
      res.json({ project });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:projectId', requireWorkspaceRole('ADMIN'), async (req, res, next) => {
  try {
    const projectId = req.params.projectId;
    await prisma.project.delete({
      where: { id: projectId, workspaceId: req.workspaceId },
    });
    await invalidateCachePrefix(`ws:${req.workspaceId}:projects`);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
