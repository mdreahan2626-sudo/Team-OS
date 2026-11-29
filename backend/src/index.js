import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import http from 'http';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './config/env.js';
import { redis } from './config/redis.js';
import { prisma } from './config/prisma.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.js';
import workspaceRoutes from './routes/workspaces.js';
import projectRoutes from './routes/projects.js';
import taskRoutes from './routes/tasks.js';
import aiRoutes from './routes/ai.js';
import notificationRoutes from './routes/notifications.js';
import contactRoutes from './routes/contacts.js';
import emailRoutes from './routes/emails.js';
import calendarRoutes from './routes/calendar.js';
import docRoutes from './routes/docs.js';
import searchRoutes from './routes/search.js';

const app = express();
const server = http.createServer(app);

const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim());

export const io = new SocketIOServer(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
});

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Unauthorized'));
  try {
    socket.user = jwt.verify(token, env.JWT_SECRET);
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  if (socket.user?.userId) {
    socket.join(`user:${socket.user.userId}`);
  }
  socket.on('doc:join', (docId) => {
    if (docId) socket.join(`doc:${docId}`);
  });
  socket.on('doc:leave', (docId) => {
    if (docId) socket.leave(`doc:${docId}`);
  });
});

app.use(helmet());
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '10mb' }));

app.get('/health', async (_req, res) => {
  let dbOk = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }
  res.json({
    status: dbOk ? 'ok' : 'degraded',
    db: dbOk,
    redis: redis.status,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/workspaces/:workspaceId/projects', projectRoutes);
app.use('/api/workspaces/:workspaceId/tasks', taskRoutes);
app.use('/api/workspaces/:workspaceId/ai', aiRoutes);
app.use('/api/workspaces/:workspaceId/contacts', contactRoutes);
app.use('/api/workspaces/:workspaceId/emails', emailRoutes);
app.use('/api/workspaces/:workspaceId/calendar', calendarRoutes);
app.use('/api/workspaces/:workspaceId/docs', docRoutes);
app.use('/api/workspaces/:workspaceId/search', searchRoutes);

app.use(errorHandler);

async function start() {
  try {
    await redis.connect().catch((err) => {
      console.warn('[Redis] starting without active Redis cache:', err.message);
    });

    server.listen(env.PORT, '0.0.0.0', () => {
      console.log(`[TeamOS Backend] listening on http://0.0.0.0:${env.PORT}`);
    });
  } catch (err) {
    console.error('[TeamOS Backend] failed to start:', err);
    process.exit(1);
  }
}

start();
