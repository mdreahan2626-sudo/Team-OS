import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash2, Send } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

export function TaskDetailPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeWorkspaceId } = useAuthStore();
  const [commentBody, setCommentBody] = useState('');
  const [subTaskTitle, setSubTaskTitle] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['task', activeWorkspaceId, taskId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`),
    enabled: !!activeWorkspaceId && !!taskId,
  });

  const { data: membersData } = useQuery({
    queryKey: ['members', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/members`),
    enabled: !!activeWorkspaceId,
  });

  const updateMutation = useMutation({
    mutationFn: (patch) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task', activeWorkspaceId, taskId] });
      queryClient.invalidateQueries({ queryKey: ['tasks', activeWorkspaceId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', activeWorkspaceId] });
      navigate('/board');
    },
  });

  const commentMutation = useMutation({
    mutationFn: (body) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    onSuccess: () => {
      setCommentBody('');
      queryClient.invalidateQueries({ queryKey: ['task', activeWorkspaceId, taskId] });
    },
  });

  const subTaskMutation = useMutation({
    mutationFn: (title) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          projectId: data.task.projectId,
          parentId: taskId,
          title,
          status: 'TODO',
          priority: 'MEDIUM',
        }),
      }),
    onSuccess: () => {
      setSubTaskTitle('');
      queryClient.invalidateQueries({ queryKey: ['task', activeWorkspaceId, taskId] });
    },
  });

  if (isLoading) return <div className="p-6 text-sm text-slate-400">Loading task...</div>;
  const task = data?.task;
  if (!task) return <div className="p-6 text-sm text-rose-400">Task not found.</div>;

  const members = membersData?.members ?? [];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link to="/board" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
          <ArrowLeft className="w-4 h-4" /> Back to Board
        </Link>
        <button
          onClick={() => deleteMutation.mutate()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10 border border-rose-500/20"
        >
          <Trash2 className="w-3.5 h-3.5" /> Delete
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
            <div className="text-xs font-mono text-indigo-400">
              {task.project?.key}-{task.number}
            </div>
            <h1 className="text-2xl font-bold">{task.title}</h1>
            <p className="text-sm text-slate-300 whitespace-pre-wrap">
              {task.description || 'No description provided.'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <h2 className="text-sm font-semibold">Sub-tasks ({task.subTasks?.length ?? 0})</h2>
            <div className="space-y-2">
              {task.subTasks?.map((st) => (
                <Link
                  key={st.id}
                  to={`/tasks/${st.id}`}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-800/50 hover:bg-slate-800 text-sm"
                >
                  <span>{st.title}</span>
                  <span className="text-xs text-slate-400">{st.status}</span>
                </Link>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (subTaskTitle.trim()) subTaskMutation.mutate(subTaskTitle.trim());
              }}
              className="flex gap-2 pt-1"
            >
              <input
                value={subTaskTitle}
                onChange={(e) => setSubTaskTitle(e.target.value)}
                placeholder="Add a sub-task..."
                className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <h2 className="text-sm font-semibold">Comments ({task.comments?.length ?? 0})</h2>
            <div className="space-y-3">
              {task.comments?.map((c) => (
                <div key={c.id} className="rounded-lg bg-slate-800/50 p-3 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium text-slate-200">{c.author.name}</span>
                    <span>{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-sm text-slate-200 whitespace-pre-wrap">{c.body}</p>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (commentBody.trim()) commentMutation.mutate(commentBody.trim());
              }}
              className="flex gap-2"
            >
              <input
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={commentMutation.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
              >
                <Send className="w-3.5 h-3.5" /> Post
              </button>
            </form>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <h2 className="text-sm font-semibold">Details</h2>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Status</label>
              <select
                value={task.status}
                onChange={(e) => updateMutation.mutate({ status: e.target.value })}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
              >
                <option value="BACKLOG">Backlog</option>
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="IN_REVIEW">In Review</option>
                <option value="DONE">Done</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Priority</label>
              <select
                value={task.priority}
                onChange={(e) => updateMutation.mutate({ priority: e.target.value })}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Assignee</label>
              <select
                value={task.assigneeId || ''}
                onChange={(e) => updateMutation.mutate({ assigneeId: e.target.value || null })}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user.id} value={m.user.id}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <h2 className="text-sm font-semibold">Activity Log</h2>
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {task.activities?.map((act) => (
                <div key={act.id} className="text-xs text-slate-400 border-l-2 border-slate-700 pl-2.5">
                  <span className="text-slate-200 font-medium">{act.actor.name}</span>{' '}
                  <span>{act.action.toLowerCase().replace('_', ' ')}</span>
                  <div className="text-[11px] text-slate-500">
                    {new Date(act.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
