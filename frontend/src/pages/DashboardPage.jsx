import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, FolderKanban, ListTodo, ArrowRight } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

export function DashboardPage() {
  const { activeWorkspaceId, workspaces } = useAuthStore();
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);

  const { data: projectsData } = useQuery({
    queryKey: ['projects', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/projects`),
    enabled: !!activeWorkspaceId,
  });

  const { data: tasksData } = useQuery({
    queryKey: ['tasks', activeWorkspaceId, 'dashboard'],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/tasks?limit=50`),
    enabled: !!activeWorkspaceId,
  });

  const projects = projectsData?.projects ?? [];
  const tasks = tasksData?.tasks ?? [];
  const inProgressCount = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const doneCount = tasks.filter((t) => t.status === 'DONE').length;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{activeWs?.name || 'Dashboard'}</h1>
          <p className="text-sm text-slate-400">Overview of your projects, active tickets, and team progress.</p>
        </div>
        <Link
          to="/board"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
        >
          Open Board <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Projects</span>
            <FolderKanban className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold">{projects.length}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>In Progress</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold">{inProgressCount}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Completed (recent)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold">{doneCount}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-indigo-400" /> Projects
          </h2>
          <div className="space-y-2.5">
            {projects.map((p) => (
              <Link
                key={p.id}
                to="/board"
                className="flex items-center justify-between p-3 rounded-lg bg-slate-800/50 hover:bg-slate-800 border border-slate-800 transition"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <div>
                    <div className="text-sm font-medium">{p.name}</div>
                    <div className="text-xs text-slate-400">{p.key}</div>
                  </div>
                </div>
                <span className="text-xs text-slate-400">{p._count?.tasks ?? 0} tasks</span>
              </Link>
            ))}
            {projects.length === 0 && (
              <p className="text-sm text-slate-500">No projects yet. Create one in Settings.</p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <ListTodo className="w-4 h-4 text-indigo-400" /> Recent Tasks
          </h2>
          <div className="space-y-2">
            {tasks.slice(0, 8).map((t) => (
              <Link
                key={t.id}
                to={`/tasks/${t.id}`}
                className="flex items-center justify-between p-2.5 rounded-lg hover:bg-slate-800/60 transition"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">
                    <span className="text-xs text-slate-400 mr-2">
                      {t.project?.key}-{t.number}
                    </span>
                    {t.title}
                  </div>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0 ml-2">
                  {t.status.replace('_', ' ')}
                </span>
              </Link>
            ))}
            {tasks.length === 0 && (
              <p className="text-sm text-slate-500">No tasks yet. Head to Board & Tasks to create one.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
