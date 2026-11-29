import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';

export function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid authorization header' });
    return;
  }

  const token = header.slice(7);
  try {
    req.user = jwt.verify(token, env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

const ROLE_ORDER = {
  VIEWER: 1,
  MEMBER: 2,
  ADMIN: 3,
};

export function requireWorkspaceRole(minRole = 'VIEWER') {
  return async (req, res, next) => {
    const workspaceId = req.params.workspaceId || req.headers['x-workspace-id'];
    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId is required' });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const membership = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: req.user.userId,
        },
      },
    });

    if (!membership) {
      res.status(403).json({ error: 'Not a member of this workspace' });
      return;
    }

    if (ROLE_ORDER[membership.role] < ROLE_ORDER[minRole]) {
      res.status(403).json({ error: `Requires ${minRole} role or higher` });
      return;
    }

    req.workspaceId = workspaceId;
    req.workspaceRole = membership.role;
    next();
  };
}
