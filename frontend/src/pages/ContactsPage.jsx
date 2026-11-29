import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users, Plus, Mail, Phone, Building2, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

export function ContactsPage() {
  const queryClient = useQueryClient();
  const { activeWorkspaceId } = useAuthStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['contacts', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/contacts`),
    enabled: !!activeWorkspaceId,
  });

  const addMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/contacts`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setName('');
      setEmail('');
      setPhone('');
      setCompany('');
      setRole('');
      setNotes('');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['contacts', activeWorkspaceId] });
    },
    onError: (err) => setError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/contacts/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contacts', activeWorkspaceId] }),
  });

  const memberContacts = data?.memberContacts ?? [];
  const contacts = data?.contacts ?? [];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-2.5 border-b border-slate-800 pb-4">
        <div className="h-9 w-9 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
          <Users className="w-5 h-5 text-indigo-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight">Shared Contacts & Directory</h1>
          <p className="text-xs text-slate-400">
            Workspace team members and shared external contacts (automatically included in assignment notifications)
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <h2 className="text-sm font-semibold">Workspace Members ({memberContacts.length})</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {memberContacts.map((m) => (
            <div key={m.id} className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-100">{m.name}</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                  {m.workspaceRole}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Mail className="w-3.5 h-3.5" /> {m.email}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <h2 className="text-sm font-semibold">Share a Contact</h2>
        {error && (
          <div className="rounded-md bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            addMutation.mutate({ name, email, phone, company, role, notes });
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name *"
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            required
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone"
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
          />
          <input
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Company"
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
          />
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Role / Title"
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={addMutation.isPending}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-medium text-white"
          >
            <Plus className="w-4 h-4" /> Share Contact
          </button>
        </form>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <h2 className="text-sm font-semibold">Shared Contacts ({contacts.length})</h2>
        {isLoading ? (
          <div className="text-sm text-slate-400">Loading contacts...</div>
        ) : contacts.length === 0 ? (
          <p className="text-sm text-slate-500">No shared contacts yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {contacts.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-slate-100">{c.name}</div>
                    {c.role && <div className="text-xs text-indigo-300">{c.role}</div>}
                  </div>
                  <button
                    onClick={() => deleteMutation.mutate(c.id)}
                    className="text-slate-500 hover:text-rose-400"
                    title="Delete contact"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {c.company && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Building2 className="w-3.5 h-3.5" /> {c.company}
                  </div>
                )}
                {c.email && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Mail className="w-3.5 h-3.5" /> {c.email}
                  </div>
                )}
                {c.phone && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Phone className="w-3.5 h-3.5" /> {c.phone}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
