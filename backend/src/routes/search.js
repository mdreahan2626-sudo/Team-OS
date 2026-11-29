import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceRole } from '../middleware/auth.js';

const router = Router({ mergeParams: true });
router.use(authenticate);

router.get('/', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ tasks: [], docs: [], contacts: [], emails: [], comments: [] });
      return;
    }

    const [tasks, docs, contacts, emails, comments] = await Promise.all([
      prisma.task.findMany({
        where: {
          workspaceId: req.workspaceId,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
        include: {
          project: { select: { key: true, name: true } },
          assignee: { select: { name: true } },
        },
        take: 25,
      }),
      prisma.doc.findMany({
        where: {
          workspaceId: req.workspaceId,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { plainText: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 15,
      }),
      prisma.contact.findMany({
        where: {
          workspaceId: req.workspaceId,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            { company: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 15,
      }),
      prisma.emailMessage.findMany({
        where: {
          workspaceId: req.workspaceId,
          OR: [
            { subject: { contains: q, mode: 'insensitive' } },
            { body: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 15,
      }),
      prisma.comment.findMany({
        where: {
          task: { workspaceId: req.workspaceId },
          body: { contains: q, mode: 'insensitive' },
        },
        include: {
          author: { select: { name: true } },
          task: { select: { id: true, title: true, number: true, project: { select: { key: true } } } },
        },
        take: 15,
      }),
    ]);

    res.json({ tasks, docs, contacts, emails, comments });
  } catch (err) {
    next(err);
  }
});

export default router;
