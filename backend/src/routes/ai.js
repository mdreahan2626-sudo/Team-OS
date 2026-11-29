import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { runAgentChat } from '../services/ai/agent.js';
import { geminiProvider, ollamaProvider } from '../services/ai/providers.js';
import { env } from '../config/env.js';

const router = Router({ mergeParams: true });
router.use(authenticate);

const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1),
      })
    )
    .min(1),
});

router.get('/status', requireWorkspaceRole('VIEWER'), async (_req, res) => {
  const ollamaUp = await ollamaProvider.isReachable();
  res.json({
    mode: env.AI_MODE,
    geminiConfigured: geminiProvider.isAvailable(),
    geminiModel: env.GEMINI_MODEL,
    ollamaReachable: ollamaUp,
    ollamaModel: env.OLLAMA_CHAT_MODEL,
  });
});

router.post(
  '/chat',
  requireWorkspaceRole('VIEWER'),
  validateBody(chatSchema),
  async (req, res, next) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { id: true, name: true },
      });

      const result = await runAgentChat({
        workspaceId: req.workspaceId,
        userId: req.user.userId,
        userName: user?.name || 'User',
        messages: req.body.messages,
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/pending-summary', requireWorkspaceRole('VIEWER'), async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, name: true },
    });

    const result = await runAgentChat({
      workspaceId: req.workspaceId,
      userId: req.user.userId,
      userName: user?.name || 'User',
      messages: [
        {
          role: 'user',
          content:
            'Summarize everything I have to complete and all pending work in this workspace, grouped by priority and deadlines.',
        },
      ],
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
