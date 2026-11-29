import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { io } from '../index.js';

const router = Router({ mergeParams: true });
router.use(authenticate);

const createDocSchema = z.object({
  title: z.string().min(1).max(200),
  plainText: z.string().max(200000).default(''),
});

const updateDocSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  plainText: z.string().max(200000).optional(),
});

router.get('/', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const docs = await prisma.doc.findMany({
      where: { workspaceId: req.workspaceId },
      include: { creator: { select: { id: true, name: true, email: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    res.json({ docs });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireWorkspaceRole('MEMBER'),
  validateBody(createDocSchema),
  async (req, res, next) => {
    try {
      const doc = await prisma.doc.create({
        data: {
          workspaceId: req.workspaceId,
          creatorId: req.user.userId,
          title: req.body.title,
          plainText: req.body.plainText,
        },
        include: { creator: { select: { id: true, name: true, email: true } } },
      });
      res.status(201).json({ doc });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:docId',
  requireWorkspaceRole('MEMBER'),
  validateBody(updateDocSchema),
  async (req, res, next) => {
    try {
      const doc = await prisma.doc.update({
        where: { id: req.params.docId, workspaceId: req.workspaceId },
        data: {
          ...(req.body.title !== undefined ? { title: req.body.title } : {}),
          ...(req.body.plainText !== undefined ? { plainText: req.body.plainText } : {}),
        },
        include: { creator: { select: { id: true, name: true, email: true } } },
      });

      io.to(`doc:${doc.id}`).emit('doc:updated', {
        id: doc.id,
        title: doc.title,
        plainText: doc.plainText,
        updatedAt: doc.updatedAt,
        editorId: req.user.userId,
      });

      res.json({ doc });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:docId', requireWorkspaceRole('MEMBER'), async (req, res, next) => {
  try {
    await prisma.doc.deleteMany({
      where: { id: req.params.docId, workspaceId: req.workspaceId },
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
