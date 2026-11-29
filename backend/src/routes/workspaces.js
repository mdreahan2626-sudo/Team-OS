import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createNotification, getActorContactSummary } from '../services/notifications.js';

const router = Router();
router.use(authenticate);

const roleEnum = z.enum(['ADMIN', 'MEMBER', 'VIEWER']);

const createWorkspaceSchema = z.object({
  name: z.string().min(2).max(100),
});

const addMemberSchema = z.object({
  email: z.string().email(),
  role: roleEnum.default('MEMBER'),
});

const updateRoleSchema = z.object({
  role: roleEnum,
});

const createLabelSchema = z.object({
  name: z.string().min(1).max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#64748b'),
});

router.get('/', async (req, res, next) => {
  try {
    const memberships = await prisma.workspaceMember.findMany({
      where: { userId: req.user.userId },
      include: { workspace: true },
      orderBy: { joinedAt: 'asc' },
    });
    res.json({
      workspaces: memberships.map((m) => ({
        id: m.workspace.id,
        name: m.workspace.name,
        slug: m.workspace.slug,
        role: m.role,
        createdAt: m.workspace.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(createWorkspaceSchema), async (req, res, next) => {
  try {
    const { name } = req.body;
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${Math.random().toString(36).slice(2, 7)}`;

    const workspace = await prisma.workspace.create({
      data: {
        name,
        slug,
        members: { create: { userId: req.user.userId, role: 'ADMIN' } },
        projects: {
          create: { key: 'GEN', name: 'General', description: 'General tasks', color: '#6366f1' },
        },
      },
    });

    res.status(201).json({
      workspace: { id: workspace.id, name: workspace.name, slug: workspace.slug, role: 'ADMIN' },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:workspaceId/members', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const members = await prisma.workspaceMember.findMany({
      where: { workspaceId: req.workspaceId },
      include: {
        user: { select: { id: true, name: true, email: true, avatarUrl: true } },
      },
      orderBy: { joinedAt: 'asc' },
    });
    res.json({
      members: members.map((m) => ({
        id: m.id,
        role: m.role,
        joinedAt: m.joinedAt,
        user: m.user,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:workspaceId/members',
  requireWorkspaceRole('ADMIN'),
  validateBody(addMemberSchema),
  async (req, res, next) => {
    try {
      const { email, role } = req.body;
      const targetUser = await prisma.user.findUnique({ where: { email } });
      if (!targetUser) {
        res.status(404).json({ error: 'No user found with that email' });
        return;
      }

      const member = await prisma.workspaceMember.upsert({
        where: {
          workspaceId_userId: { workspaceId: req.workspaceId, userId: targetUser.id },
        },
        update: { role },
        create: {
          workspaceId: req.workspaceId,
          userId: targetUser.id,
          role,
        },
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
          workspace: { select: { name: true } },
        },
      });

      if (targetUser.id !== req.user.userId) {
        const actor = await getActorContactSummary(req.workspaceId, req.user.userId);
        await createNotification({
          workspaceId: req.workspaceId,
          userId: targetUser.id,
          title: `Added to ${member.workspace.name} as ${role}`,
          body: `${actor.name} (${actor.contactLine}) added you to workspace "${member.workspace.name}" with role ${role}.`,
          link: '/settings',
        });
      }

      res.status(201).json({ member });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:workspaceId/members/:userId',
  requireWorkspaceRole('ADMIN'),
  validateBody(updateRoleSchema),
  async (req, res, next) => {
    try {
      const targetUserId = req.params.userId;
      const updated = await prisma.workspaceMember.update({
        where: {
          workspaceId_userId: { workspaceId: req.workspaceId, userId: targetUserId },
        },
        data: { role: req.body.role },
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
          workspace: { select: { name: true } },
        },
      });

      if (targetUserId !== req.user.userId) {
        const actor = await getActorContactSummary(req.workspaceId, req.user.userId);
        await createNotification({
          workspaceId: req.workspaceId,
          userId: targetUserId,
          title: `Role updated to ${req.body.role} in ${updated.workspace.name}`,
          body: `${actor.name} (${actor.contactLine}) updated your role in "${updated.workspace.name}" to ${req.body.role}.`,
          link: '/settings',
        });
      }

      res.json({ member: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:workspaceId/labels', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const labels = await prisma.label.findMany({
      where: { workspaceId: req.workspaceId },
      orderBy: { name: 'asc' },
    });
    res.json({ labels });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:workspaceId/labels',
  requireWorkspaceRole('MEMBER'),
  validateBody(createLabelSchema),
  async (req, res, next) => {
    try {
      const label = await prisma.label.create({
        data: {
          workspaceId: req.workspaceId,
          name: req.body.name,
          color: req.body.color,
        },
      });
      res.status(201).json({ label });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
