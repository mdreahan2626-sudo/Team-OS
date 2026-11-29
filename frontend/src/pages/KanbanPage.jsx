import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, LayoutGrid, List, MessageSquare, GitBranch } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';
import { TaskModal } from '../components/TaskModal';

const COLUMNS = [
  { key: 'BACKLOG', label: 'Backlog', color: 'border-slate-700' },
  { key: 'TODO', label: 'To Do', color: 'border-sky-500/40' },
  { key: 'IN_PROGRESS', label: 'In Progress', color: 'border-amber-500/40' },
  { key: 'IN_REVIEW', label: 'In Review', color: 'border-purple-500/40' },
  { key: 'DONE', label: 'Done', color: 'border-emerald-500/40' },
];

const PRIORITY_BADGE = {
  LOW: 'bg-slate-800 text-slate-300',
  MEDIUM: 'bg-sky-500/15 text-sky-300',
  HIGH: 'bg-amber-500/15 text-amber-300',
  URGENT: 'bg-rose-500/20 text-rose-300',
};

export function KanbanPage() {
  const queryClient = useQueryClient();
  const { activeWorkspaceId, activeProjectId, setActiveProjectId } = useAuthStore();
  const [view, setView] = useState('kanban');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalStatus, setModalStatus] = useState('TODO');
  const [searchText, setSearchText] = useState('');

  const { data: projectsData } = useQuery({
    queryKey: ['projects', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/projects`),
    enabled: !!activeWorkspaceId,
  });

  const { data: membersData } = useQuery({
    queryKey: ['members', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/members`),
    enabled: !!activeWorkspaceId,
  });

  const { data: labelsData } = useQuery({
    queryKey: ['labels', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/labels`),
    enabled: !!activeWorkspaceId,
  });

  const projects = projectsData?.projects ?? [];
  const members = membersData?.members ?? [];
  const labels = labelsData?.labels ?? [];

  const params = new URLSearchParams({ limit: '100' });
  if (activeProjectId) params.set('projectId', activeProjectId);
  if (searchText.trim()) params.set('q', searchText.trim());

  const { data: tasksData, isLoading } = useQuery({
    queryKey: ['tasks', activeWorkspaceId, activeProjectId, searchText],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/tasks?${params.toString()}`),
    enabled: !!activeWorkspaceId,
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ taskId, status }) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', activeWorkspaceId] });
    },
  });

  const tasks = tasksData?.tasks ?? [];

  return (
    <div className="p-6 h-full flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight">Board & Tasks</h1>
          <select
            value={activeProjectId ?? ''}
            onChange={(e) => setActiveProjectId(e.target.value || null)}
            className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} — {p.name}
              </option>
            ))}
          </select>
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Filter tasks..."
            className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm w-48 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-slate-900 border border-slate-800 p-0.5">
            <button
              onClick={() => setView('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                view === 'kanban' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
            <button
              onClick={() => setView('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                view === 'list' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
          </div>

          <button
            onClick={() => {
              setModalStatus('TODO');
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
          >
            <Plus className="w-4 h-4" /> New Task
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="text-sm text-slate-400">Loading tasks...</div>
      ) : view === 'kanban' ? (
        <div className="flex-1 grid grid-cols-1 md:grid-cols-5 gap-4 overflow-x-auto pb-4">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);
            return (
              <div
                key={col.key}
                className={`rounded-xl border-t-2 ${col.color} bg-slate-900/50 border border-slate-800 flex flex-col min-w-[240px]`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const taskId = e.dataTransfer.getData('text/plain');
                  if (taskId) {
                    updateStatusMutation.mutate({ taskId, status: col.key });
                  }
                }}
              >
                <div className="px-3.5 py-3 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    {col.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-500">{colTasks.length}</span>
                    <button
                      onClick={() => {
                        setModalStatus(col.key);
                        setModalOpen(true);
                      }}
                      className="text-slate-400 hover:text-white"
                      title="Add task here"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-2.5 space-y-2.5 flex-1 overflow-y-auto">
                  {colTasks.map((task) => (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', task.id)}
                      className="rounded-lg border border-slate-800 bg-slate-900 p-3 hover:border-slate-700 transition cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[11px] font-mono text-slate-400">
                          {task.project?.key}-{task.number}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                            PRIORITY_BADGE[task.priority]
                          }`}
                        >
                          {task.priority}
                        </span>
                      </div>

                      <Link
                        to={`/tasks/${task.id}`}
                        className="block text-sm font-medium text-slate-100 hover:text-indigo-300 mb-2"
                      >
                        {task.title}
                      </Link>

                      {task.labels?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-2">
                          {task.labels.map(({ label }) => (
                            <span
                              key={label.id}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300"
                            >
                              {label.name}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
                        <span className="truncate">{task.assignee?.name || 'Unassigned'}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          {task._count?.subTasks > 0 && (
                            <span className="flex items-center gap-0.5">
                              <GitBranch className="w-3 h-3" /> {task._count.subTasks}
                            </span>
                          )}
                          {task._count?.comments > 0 && (
                            <span className="flex items-center gap-0.5">
                              <MessageSquare className="w-3 h-3" /> {task._count.comments}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-900 border-b border-slate-800 text-xs text-slate-400 text-left">
              <tr>
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {tasks.map((task) => (
                <tr key={task.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">
                    {task.project?.key}-{task.number}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/tasks/${task.id}`} className="hover:text-indigo-300">
                      {task.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={task.status}
                      onChange={(e) =>
                        updateStatusMutation.mutate({ taskId: task.id, status: e.target.value })
                      }
                      className="rounded bg-slate-800 border border-slate-700 px-2 py-1 text-xs"
                    >
                      {COLUMNS.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded ${PRIORITY_BADGE[task.priority]}`}>
                      {task.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{task.assignee?.name || '—'}</td>
                  <td className="px-4 py-3 text-slate-400 text-xs">
                    {task.deadline ? new Date(task.deadline).toLocaleDateString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <TaskModal
          workspaceId={activeWorkspaceId}
          projects={projects}
          members={members}
          labels={labels}
          defaultProjectId={activeProjectId}
          defaultStatus={modalStatus}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
