import { prisma } from '../config/prisma.js';
import { io } from '../index.js';

export async function getActorContactSummary(workspaceId, actorId) {
  const actor = await prisma.user.findUnique({
    where: { id: actorId },
    select: { id: true, name: true, email: true },
  });
  if (!actor) return { name: 'Someone', email: '', contactLine: '' };

  const contact = await prisma.contact.findFirst({
    where: { workspaceId, email: actor.email },
    select: { phone: true, company: true, role: true },
  });

  const parts = [actor.email];
  if (contact?.role) parts.push(contact.role);
  if (contact?.company) parts.push(contact.company);
  if (contact?.phone) parts.push(`Tel: ${contact.phone}`);

  return {
    name: actor.name,
    email: actor.email,
    contactLine: parts.filter(Boolean).join(' • '),
  };
}

export async function createNotification({ workspaceId, userId, title, body, link = null }) {
  if (!userId) return null;

  const notification = await prisma.notification.create({
    data: {
      workspaceId,
      userId,
      title,
      body,
      link,
    },
    include: {
      workspace: { select: { id: true, name: true } },
    },
  });

  io.to(`user:${userId}`).emit('notification:new', notification);
  return notification;
}
