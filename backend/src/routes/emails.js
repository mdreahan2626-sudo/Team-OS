import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createNotification, getActorContactSummary } from '../services/notifications.js';

const router = Router({ mergeParams: true });
router.use(authenticate);

const sendEmailSchema = z.object({
  toAddress: z.string().email(),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(20000),
});

router.get('/', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const folder = req.query.folder === 'SENT' ? 'SENT' : 'INBOX';
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { email: true },
    });

    const emails = await prisma.emailMessage.findMany({
      where: {
        workspaceId: req.workspaceId,
        folder,
        ...(folder === 'SENT'
          ? { fromAddress: user?.email }
          : { OR: [{ toAddress: user?.email }, { folder: 'INBOX' }] }),
      },
      orderBy: { receivedAt: 'desc' },
      take: 100,
    });

    res.json({ emails });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/send',
  requireWorkspaceRole('MEMBER'),
  validateBody(sendEmailSchema),
  async (req, res, next) => {
    try {
      const { toAddress, subject, body } = req.body;
      const sender = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { id: true, name: true, email: true },
      });

      const [sentRecord, inboxRecord] = await prisma.$transaction([
        prisma.emailMessage.create({
          data: {
            workspaceId: req.workspaceId,
            fromAddress: sender.email,
            toAddress,
            subject,
            body,
            folder: 'SENT',
            isRead: true,
          },
        }),
        prisma.emailMessage.create({
          data: {
            workspaceId: req.workspaceId,
            fromAddress: sender.email,
            toAddress,
            subject,
            body,
            folder: 'INBOX',
            isRead: false,
          },
        }),
      ]);

      // Notify recipient if they are a registered TeamOS user
      const recipientUser = await prisma.user.findUnique({
        where: { email: toAddress },
        select: { id: true },
      });
      if (recipientUser && recipientUser.id !== sender.id) {
        const actor = await getActorContactSummary(req.workspaceId, sender.id);
        await createNotification({
          workspaceId: req.workspaceId,
          userId: recipientUser.id,
          title: `New message: ${subject}`,
          body: `${actor.name} (${actor.contactLine}) sent you an email: "${body.slice(0, 120)}"`,
          link: '/inbox',
        });
      }

      res.status(201).json({ email: sentRecord, deliveredId: inboxRecord.id });
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/:emailId/read', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    await prisma.emailMessage.updateMany({
      where: { id: req.params.emailId, workspaceId: req.workspaceId },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
