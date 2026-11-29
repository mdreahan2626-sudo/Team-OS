import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router({ mergeParams: true });
router.use(authenticate);

const createContactSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(40).optional(),
  company: z.string().max(120).optional(),
  role: z.string().max(100).optional(),
  notes: z.string().max(1000).optional(),
});

router.get('/', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const [members, contacts] = await Promise.all([
      prisma.workspaceMember.findMany({
        where: { workspaceId: req.workspaceId },
        include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
        orderBy: { joinedAt: 'asc' },
      }),
      prisma.contact.findMany({
        where: { workspaceId: req.workspaceId },
        orderBy: { name: 'asc' },
      }),
    ]);

    res.json({
      memberContacts: members.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        workspaceRole: m.role,
      })),
      contacts,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireWorkspaceRole('MEMBER'),
  validateBody(createContactSchema),
  async (req, res, next) => {
    try {
      const contact = await prisma.contact.create({
        data: {
          workspaceId: req.workspaceId,
          name: req.body.name,
          email: req.body.email || null,
          phone: req.body.phone || null,
          company: req.body.company || null,
          role: req.body.role || null,
          notes: req.body.notes || null,
        },
      });
      res.status(201).json({ contact });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:contactId', requireWorkspaceRole('MEMBER'), async (req, res, next) => {
  try {
    await prisma.contact.deleteMany({
      where: { id: req.params.contactId, workspaceId: req.workspaceId },
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
