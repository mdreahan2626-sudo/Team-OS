import { prisma } from '../config/prisma.js';

export async function recordActivity({ workspaceId, taskId, actorId, action, metadata }) {
  return prisma.activityLog.create({
    data: {
      workspaceId,
      taskId,
      actorId,
      action,
      metadata,
    },
    include: {
      actor: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });
}
