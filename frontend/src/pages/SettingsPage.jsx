import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { activeWorkspaceId, workspaces, setWorkspaces } = useAuthStore();
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);

  const [newWsName, setNewWsName] = useState('');
  const [projKey, setProjKey] = useState('');
  const [projName, setProjName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('MEMBER');
  const [message, setMessage] = useState('');

  const { data: membersData } = useQuery({
    queryKey: ['members', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/members`),
    enabled: !!activeWorkspaceId,
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/projects`),
    enabled: !!activeWorkspaceId,
  });

  const createWsMutation = useMutation({
    mutationFn: (name) =>
      apiFetch('/api/workspaces', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: (res) => {
      setNewWsName('');
      setWorkspaces([...workspaces, res.workspace]);
      setMessage(`Workspace "${res.workspace.name}" created.`);
    },
    onError: (err) => setMessage(err.message),
  });

  const createProjMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/projects`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setProjKey('');
      setProjName('');
      queryClient.invalidateQueries({ queryKey: ['projects', activeWorkspaceId] });
      setMessage('Project created.');
    },
    onError: (err) => setMessage(err.message),
  });

  const inviteMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/members`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setInviteEmail('');
      queryClient.invalidateQueries({ queryKey: ['members', activeWorkspaceId] });
      setMessage('Member added.');
    },
    onError: (err) => setMessage(err.message),
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ userId, role }) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/members/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', activeWorkspaceId] });
      setMessage('Member role updated.');
    },
    onError: (err) => setMessage(err.message),
  });

  const members = membersData?.members ?? [];
  const projects = projectsData?.projects ?? [];

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Workspace Settings</h1>
        <p className="text-sm text-slate-400">
          Manage projects, team members, and roles for {activeWs?.name}.
        </p>
      </div>

      {message && (
        <div className="rounded-lg bg-indigo-500/10 border border-indigo-500/30 px-4 py-2.5 text-sm text-indigo-300">
          {message}
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <h2 className="text-sm font-semibold">Projects</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {projects.map((p) => (
            <div key={p.id} className="p-3 rounded-lg bg-slate-800/60 border border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{p.name}</div>
                <div className="text-xs text-slate-400">{p.key}</div>
              </div>
              <span className="text-xs text-slate-400">{p._count?.tasks ?? 0} tasks</span>
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (projKey && projName) createProjMutation.mutate({ key: projKey, name: projName });
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            value={projKey}
            onChange={(e) => setProjKey(e.target.value.toUpperCase())}
            placeholder="KEY (e.g. APP)"
            maxLength={10}
            className="w-32 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            required
          />
          <input
            value={projName}
            onChange={(e) => setProjName(e.target.value)}
            placeholder="Project name"
            className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            required
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
          >
            Add Project
          </button>
        </form>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <h2 className="text-sm font-semibold">Members</h2>
        <div className="divide-y divide-slate-800">
          {members.map((m) => (
            <div key={m.id} className="py-2.5 flex items-center justify-between text-sm">
              <div>
                <div className="font-medium">{m.user.name}</div>
                <div className="text-xs text-slate-400">{m.user.email}</div>
              </div>
              {activeWs?.role === 'ADMIN' ? (
                <select
                  value={m.role}
                  onChange={(e) =>
                    updateRoleMutation.mutate({ userId: m.user.id, role: e.target.value })
                  }
                  className="text-xs px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-slate-200"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="MEMBER">MEMBER</option>
                  <option value="VIEWER">VIEWER</option>
                </select>
              ) : (
                <span className="text-xs px-2.5 py-1 rounded bg-slate-800 text-slate-300">{m.role}</span>
              )}
            </div>
          ))}
        </div>
        {activeWs?.role === 'ADMIN' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (inviteEmail) inviteMutation.mutate({ email: inviteEmail, role: inviteRole });
            }}
            className="flex flex-wrap gap-2 pt-2"
          >
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Existing user email..."
              className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
              required
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            >
              <option value="ADMIN">ADMIN</option>
              <option value="MEMBER">MEMBER</option>
              <option value="VIEWER">VIEWER</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
            >
              Add Member
            </button>
          </form>
        )}
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <h2 className="text-sm font-semibold">Role Definitions & Permissions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 space-y-1">
            <div className="font-semibold text-indigo-300">ADMIN</div>
            <p className="text-slate-400">
              Full workspace control: invite/remove members, change roles, delete projects, and manage all tasks, docs, calendar, contacts, and emails.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 space-y-1">
            <div className="font-semibold text-emerald-300">MEMBER</div>
            <p className="text-slate-400">
              Create and edit projects, tasks, sub-tasks, comments, docs, calendar events, contacts, and send emails/messages. Cannot manage member roles.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 space-y-1">
            <div className="font-semibold text-slate-300">VIEWER</div>
            <p className="text-slate-400">
              Read-only access to boards, tasks, docs, calendar, contacts, search, and AI summaries. Cannot create, edit, or delete workspace items.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <h2 className="text-sm font-semibold">Create Another Workspace</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newWsName.trim()) createWsMutation.mutate(newWsName.trim());
          }}
          className="flex gap-2"
        >
          <input
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            placeholder="New workspace name..."
            className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium"
          >
            Create
          </button>
        </form>
      </div>
    </div>
  );
}
