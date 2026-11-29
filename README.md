# TeamOS — AI Operating System for Teams

An offline-first project management and team workspace platform (Jira + Lark) with built-in AI, real-time collaboration, and pgvector semantic search.

## Tech Stack
- **Frontend**: React 19 + JavaScript + Vite + Tailwind CSS v4 + TanStack Query + Zustand
- **Backend**: Node.js + Express + JavaScript (ESM) + Socket.IO + Zod
- **Database**: PostgreSQL 16 + pgvector (Prisma ORM)
- **Cache & Queue**: Redis + BullMQ
- **Offline**: PWA Service Worker + IndexedDB (Dexie) + Yjs CRDT

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` and set your secrets (`JWT_SECRET`, optional AI keys):
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL, Redis, Backend, and Frontend:
   ```bash
   docker compose up --build
   ```
   Or for fully local LAN mode with Ollama:
   ```bash
   docker compose --profile local up --build
   ```

## Local Development (without Docker for app servers)

1. Start PostgreSQL (with `pgvector`) and Redis:
   ```bash
   docker compose up -d postgres redis
   ```
2. Push Prisma schema and generate client:
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma db push
   npm run dev
   ```
3. Start Frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173`.
