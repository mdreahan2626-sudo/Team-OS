# TeamOS — AI Operating System for Teams

An all-in-one project management, real-time collaboration, and agentic AI workspace (combining **Jira-style task tracking + Lark-style team communication + AI assistant**).

## Live Deployment

- **Live Web App:** https://teamos-frontend.onrender.com
- **Backend API:** https://teamos-backend-jk5e.onrender.com
- **API Health Check:** https://teamos-backend-jk5e.onrender.com/health

> *Note: Hosted on Render free tier — the first request after inactivity may take ~30 seconds to wake up.*

---

## Core Features

1. **Auth, Workspaces & Role-Based Access Control (RBAC)**
   - JWT authentication (signup/login) with automatic default workspace & project creation.
   - Multi-workspace support with role hierarchy:
     - **`ADMIN`**: Full workspace control (manage members/roles, delete projects, manage all items).
     - **`MEMBER`**: Create and edit projects, tasks, docs, calendar events, contacts, and send messages.
     - **`VIEWER`**: Read-only access to boards, tasks, docs, calendar, contacts, search, and AI summaries.
2. **Projects, Kanban Board & Task Management**
   - Drag-and-drop **Kanban Board** and **List View** with status (`BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`), priority (`LOW`, `MEDIUM`, `HIGH`, `URGENT`), assignee, labels, deadlines, and cursor-based pagination.
   - **Task Detail** view with sub-tasks, comments, inline updates, and a full **Activity Log**.
3. **Agentic AI Assistant (`/ai`)**
   - Powered by **Google Gemini** (`gemini-2.5-flash`) with **Ollama** local/offline fallback.
   - Multi-step tool calling against live workspace data:
     - Summarize pending work, overdue items, and priorities (`Summarize Pending Work`).
     - Search across tasks and docs.
     - Create tasks and update task statuses directly from chat, with clickable task citations (`[TEAM-1]`).
4. **Real-Time Notifications, Shared Contacts & Email Messaging (`/inbox`, `/contacts`)**
   - Live **Socket.IO** notifications (`notification:new`) showing **who** added or assigned you, **which task/workspace**, **what role** you were given, and the sender's **shared contact details**.
   - **Shared Contacts Directory**: Automatically shares workspace member details plus custom contacts (email, phone, company, role).
   - **Team Email & Messaging**: Inbox/Sent folders, contact quick-pick, and direct replies.
5. **Real-Time Collaborative Docs (`/docs`)**
   - Create and edit workspace docs with live Socket.IO synchronization across connected clients.
6. **Shared Team Calendar (`/calendar`)**
   - Schedule team events alongside an automatic timeline of upcoming task deadlines.
7. **Unified Workspace Search (`/search`)**
   - Search across tasks, docs, comments, contacts, and emails from one search bar.

---

## Use Cases

- **Software & Product Teams**: Sprint boards, sub-tasks, technical docs, and AI standup/pending-work digests.
- **Event Management & Operations Teams**: Vendor/contact directory, shared event calendar, task assignments with instant notifications, and run-of-show docs.
- **Agencies & Client Delivery**: Separate workspaces per client with `ADMIN`/`MEMBER`/`VIEWER` permissions.
- **Offline / LAN-First Environments**: Self-host locally with Docker Compose (`--profile local` with Ollama).

---

## Tech Stack

- **Frontend:** React 19, JavaScript, Vite, Tailwind CSS v4, TanStack Query, Zustand, Socket.IO Client
- **Backend:** Node.js, Express, JavaScript (ESM), Socket.IO, Zod, Prisma ORM
- **Database & Cache:** PostgreSQL (`pgvector`), Redis
- **AI:** Google Gemini API + Ollama fallback
- **Deployment:** Render (`render.yaml` Blueprint) & Docker Compose

---

## Local Development

1. Copy `.env.example` to `.env` and fill in your credentials (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, etc.):
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL (`pgvector`) and Redis (optional if using Supabase):
   ```bash
   docker compose up -d postgres redis
   ```
   Or run everything locally including Ollama:
   ```bash
   docker compose --profile local up --build
   ```
3. Start the Backend:
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma db push
   npm run dev
   ```
4. Start the Frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
