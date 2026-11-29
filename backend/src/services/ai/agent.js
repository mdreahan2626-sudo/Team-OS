import { prisma } from '../../config/prisma.js';
import { invalidateCachePrefix } from '../../config/redis.js';
import { geminiProvider, ollamaProvider } from './providers.js';
import { env } from '../../config/env.js';

const AGENT_TOOLS = [
  {
    name: 'get_my_pending_work',
    description:
      'Fetch all incomplete/pending tasks in the workspace (and those assigned specifically to the current user), including priority, status, deadline, sub-tasks, and recent comments.',
    parameters: {
      type: 'OBJECT',
      properties: {
        onlyMine: {
          type: 'BOOLEAN',
          description: 'If true, return only tasks assigned to the current user. If false, return all pending workspace tasks.',
        },
        projectKey: {
          type: 'STRING',
          description: 'Optional project key (e.g. TEAM) to filter by.',
        },
      },
    },
  },
  {
    name: 'search_workspace',
    description:
      'Search across tasks, comments, projects, and docs in the workspace by keyword.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Search keyword or phrase.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_project_digest',
    description:
      'Get counts by status, overdue tasks, and high-priority items across projects in the workspace.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectKey: {
          type: 'STRING',
          description: 'Optional project key.',
        },
      },
    },
  },
  {
    name: 'create_task',
    description: 'Create a new task/ticket in a project.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectKey: {
          type: 'STRING',
          description: 'Project key (e.g. TEAM). Defaults to first project if omitted.',
        },
        title: { type: 'STRING', description: 'Task title.' },
        description: { type: 'STRING', description: 'Task description.' },
        priority: {
          type: 'STRING',
          description: 'LOW, MEDIUM, HIGH, or URGENT',
        },
        status: {
          type: 'STRING',
          description: 'BACKLOG, TODO, IN_PROGRESS, IN_REVIEW, or DONE',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_task_status',
    description: 'Update the status of an existing task by its key (e.g. TEAM-1) or ID.',
    parameters: {
      type: 'OBJECT',
      properties: {
        taskKey: {
          type: 'STRING',
          description: 'Task key like TEAM-1.',
        },
        status: {
          type: 'STRING',
          description: 'New status: BACKLOG, TODO, IN_PROGRESS, IN_REVIEW, or DONE',
        },
      },
      required: ['taskKey', 'status'],
    },
  },
];

async function executeTool(name, args, ctx) {
  const { workspaceId, userId } = ctx;

  if (name === 'get_my_pending_work') {
    const where = {
      workspaceId,
      status: { not: 'DONE' },
      ...(args?.onlyMine ? { assigneeId: userId } : {}),
      ...(args?.projectKey
        ? { project: { key: args.projectKey.toUpperCase() } }
        : {}),
    };

    const tasks = await prisma.task.findMany({
      where,
      include: {
        project: { select: { key: true, name: true } },
        assignee: { select: { id: true, name: true, email: true } },
        comments: {
          orderBy: { createdAt: 'desc' },
          take: 2,
          include: { author: { select: { name: true } } },
        },
        _count: { select: { subTasks: true, comments: true } },
      },
      orderBy: [{ priority: 'desc' }, { deadline: 'asc' }, { createdAt: 'desc' }],
      take: 40,
    });

    const now = new Date();
    return {
      totalPending: tasks.length,
      tasks: tasks.map((t) => ({
        id: t.id,
        key: `${t.project.key}-${t.number}`,
        title: t.title,
        description: t.description?.slice(0, 300) || null,
        status: t.status,
        priority: t.priority,
        assignee: t.assignee?.name || 'Unassigned',
        assignedToMe: t.assigneeId === userId,
        deadline: t.deadline ? t.deadline.toISOString() : null,
        overdue: Boolean(t.deadline && t.deadline < now),
        subTaskCount: t._count.subTasks,
        recentComments: t.comments.map((c) => `${c.author.name}: ${c.body.slice(0, 120)}`),
      })),
    };
  }

  if (name === 'search_workspace') {
    const q = String(args?.query || '').trim();
    const [tasks, docs] = await Promise.all([
      prisma.task.findMany({
        where: {
          workspaceId,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
        include: {
          project: { select: { key: true } },
          assignee: { select: { name: true } },
        },
        take: 15,
      }),
      prisma.doc.findMany({
        where: {
          workspaceId,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { plainText: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 10,
      }),
    ]);

    return {
      tasks: tasks.map((t) => ({
        id: t.id,
        key: `${t.project.key}-${t.number}`,
        title: t.title,
        status: t.status,
        priority: t.priority,
        assignee: t.assignee?.name || 'Unassigned',
      })),
      docs: docs.map((d) => ({ id: d.id, title: d.title, snippet: d.plainText.slice(0, 200) })),
    };
  }

  if (name === 'get_project_digest') {
    const projects = await prisma.project.findMany({
      where: {
        workspaceId,
        ...(args?.projectKey ? { key: args.projectKey.toUpperCase() } : {}),
      },
      include: {
        tasks: {
          select: { id: true, number: true, title: true, status: true, priority: true, deadline: true },
        },
      },
    });

    const now = new Date();
    return projects.map((p) => {
      const byStatus = { BACKLOG: 0, TODO: 0, IN_PROGRESS: 0, IN_REVIEW: 0, DONE: 0 };
      const overdue = [];
      for (const t of p.tasks) {
        byStatus[t.status] = (byStatus[t.status] || 0) + 1;
        if (t.status !== 'DONE' && t.deadline && t.deadline < now) {
          overdue.push(`${p.key}-${t.number}: ${t.title}`);
        }
      }
      return {
        key: p.key,
        name: p.name,
        totalTasks: p.tasks.length,
        byStatus,
        overdue,
      };
    });
  }

  if (name === 'create_task') {
    const project = args?.projectKey
      ? await prisma.project.findFirst({
          where: { workspaceId, key: args.projectKey.toUpperCase() },
        })
      : await prisma.project.findFirst({ where: { workspaceId }, orderBy: { createdAt: 'asc' } });

    if (!project) return { error: 'No project found in workspace' };

    const last = await prisma.task.findFirst({
      where: { projectId: project.id },
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    const nextNumber = (last?.number ?? 0) + 1;

    const validPriorities = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
    const validStatuses = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
    const priority = validPriorities.includes(args?.priority) ? args.priority : 'MEDIUM';
    const status = validStatuses.includes(args?.status) ? args.status : 'TODO';

    const created = await prisma.task.create({
      data: {
        workspaceId,
        projectId: project.id,
        number: nextNumber,
        title: args.title,
        description: args.description || null,
        priority,
        status,
        creatorId: userId,
        assigneeId: userId,
        position: nextNumber * 1000,
      },
    });

    await invalidateCachePrefix(`ws:${workspaceId}:tasks:`);
    await invalidateCachePrefix(`ws:${workspaceId}:projects`);

    return {
      created: true,
      id: created.id,
      key: `${project.key}-${created.number}`,
      title: created.title,
      status: created.status,
      priority: created.priority,
    };
  }

  if (name === 'update_task_status') {
    const match = String(args?.taskKey || '').match(/^([A-Za-z]+)-(\d+)$/);
    if (!match) return { error: 'Invalid taskKey format. Expected e.g. TEAM-1' };
    const [, key, numStr] = match;
    const task = await prisma.task.findFirst({
      where: {
        workspaceId,
        number: Number(numStr),
        project: { key: key.toUpperCase() },
      },
    });
    if (!task) return { error: `Task ${args.taskKey} not found` };

    const updated = await prisma.task.update({
      where: { id: task.id },
      data: { status: args.status },
    });
    await invalidateCachePrefix(`ws:${workspaceId}:tasks:`);
    return { updated: true, id: updated.id, key: args.taskKey.toUpperCase(), status: updated.status };
  }

  return { error: `Unknown tool: ${name}` };
}

function buildFallbackSummary(pendingData, userName) {
  const tasks = pendingData.tasks || [];
  if (tasks.length === 0) {
    return `Hi ${userName}, you have **0 pending tasks** in this workspace right now. Everything is caught up!`;
  }

  const urgent = tasks.filter((t) => t.priority === 'URGENT' || t.priority === 'HIGH');
  const overdue = tasks.filter((t) => t.overdue);
  const inProgress = tasks.filter((t) => t.status === 'IN_PROGRESS');

  const lines = [
    `### Pending Work Summary (${tasks.length} open tasks)`,
    '',
  ];
  if (overdue.length > 0) {
    lines.push(`**Overdue (${overdue.length}):**`);
    overdue.forEach((t) => lines.push(`- **[${t.key}]** ${t.title} *(Due ${t.deadline.slice(0, 10)})*`));
    lines.push('');
  }
  if (urgent.length > 0) {
    lines.push(`**High / Urgent Priority (${urgent.length}):**`);
    urgent.forEach((t) => lines.push(`- **[${t.key}]** ${t.title} — ${t.status} (${t.priority})`));
    lines.push('');
  }
  if (inProgress.length > 0) {
    lines.push(`**Currently In Progress (${inProgress.length}):**`);
    inProgress.forEach((t) => lines.push(`- **[${t.key}]** ${t.title}`));
    lines.push('');
  }
  const rest = tasks.filter((t) => !t.overdue && t.priority !== 'URGENT' && t.priority !== 'HIGH' && t.status !== 'IN_PROGRESS');
  if (rest.length > 0) {
    lines.push(`**Other Pending (${rest.length}):**`);
    rest.slice(0, 10).forEach((t) => lines.push(`- **[${t.key}]** ${t.title} — ${t.status}`));
  }
  return lines.join('\n');
}

export async function runAgentChat({ workspaceId, userId, userName, messages }) {
  const systemInstruction = `You are TeamOS AI, an agentic workspace assistant for ${userName}.
Always use your tools to inspect real tasks, projects, and workspace data before answering questions about pending work, priorities, deadlines, or project status.
When referencing a task, ALWAYS cite its key in brackets like [TEAM-1].
Be concise, actionable, and organize pending work by urgency (Overdue, Urgent/High, In Progress, To Do).`;

  const toolTrace = [];
  const citedTasks = new Map();

  const collectCitations = (result) => {
    if (result?.tasks && Array.isArray(result.tasks)) {
      for (const t of result.tasks) {
        if (t.id && t.key) citedTasks.set(t.key, { id: t.id, key: t.key, title: t.title, status: t.status });
      }
    }
    if (result?.created && result.id && result.key) {
      citedTasks.set(result.key, { id: result.id, key: result.key, title: result.title, status: result.status });
    }
  };

  // Try Gemini online with tool calling first (unless AI_MODE=offline)
  if (env.AI_MODE !== 'offline' && geminiProvider.isAvailable()) {
    try {
      const convo = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

      for (let step = 0; step < 5; step++) {
        const res = await geminiProvider.answer({
          messages: convo,
          systemInstruction,
          tools: AGENT_TOOLS,
        });

        if (res.functionCalls.length === 0) {
          return {
            provider: 'gemini',
            model: res.model,
            reply: res.text,
            toolCalls: toolTrace,
            citations: Array.from(citedTasks.values()),
          };
        }

        convo.push({ role: 'model', parts: res.rawParts });

        const responseParts = [];
        for (const call of res.functionCalls) {
          const result = await executeTool(call.name, call.args || {}, { workspaceId, userId });
          collectCitations(result);
          toolTrace.push({ name: call.name, args: call.args || {} });
          responseParts.push({
            functionResponse: {
              name: call.name,
              response: { result },
            },
          });
        }
        convo.push({ role: 'user', parts: responseParts });
      }
    } catch (err) {
      console.warn('[AI Agent] Gemini failed, falling back:', err.message);
    }
  }

  // Fallback: fetch pending work directly + summarize via Ollama or deterministic formatter
  const pendingData = await executeTool('get_my_pending_work', { onlyMine: false }, { workspaceId, userId });
  collectCitations(pendingData);
  toolTrace.push({ name: 'get_my_pending_work', args: { onlyMine: false } });

  if (await ollamaProvider.isReachable()) {
    try {
      const lastUserMsg = messages[messages.length - 1]?.content || 'Summarize my pending work';
      const ollamaRes = await ollamaProvider.answer({
        systemInstruction,
        messages: [
          {
            role: 'user',
            content: `User request: ${lastUserMsg}\n\nWorkspace pending tasks JSON:\n${JSON.stringify(pendingData, null, 2)}`,
          },
        ],
      });
      return {
        provider: 'ollama',
        model: ollamaRes.model,
        reply: ollamaRes.text,
        toolCalls: toolTrace,
        citations: Array.from(citedTasks.values()),
      };
    } catch (err) {
      console.warn('[AI Agent] Ollama failed:', err.message);
    }
  }

  return {
    provider: 'local-fallback',
    model: 'rule-based',
    reply: buildFallbackSummary(pendingData, userName),
    toolCalls: toolTrace,
    citations: Array.from(citedTasks.values()),
  };
}
