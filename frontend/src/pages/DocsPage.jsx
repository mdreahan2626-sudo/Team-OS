import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus, Save, Trash2 } from 'lucide-react';
import { io } from 'socket.io-client';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

export function DocsPage() {
  const queryClient = useQueryClient();
  const { activeWorkspaceId, token } = useAuthStore();
  const [selectedId, setSelectedId] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [title, setTitle] = useState('');
  const [plainText, setPlainText] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data } = useQuery({
    queryKey: ['docs', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/docs`),
    enabled: !!activeWorkspaceId,
  });

  const docs = data?.docs ?? [];
  const activeDoc = docs.find((d) => d.id === selectedId) || docs[0] || null;

  useEffect(() => {
    if (activeDoc) {
      setSelectedId(activeDoc.id);
      setTitle(activeDoc.title);
      setPlainText(activeDoc.plainText || '');
    }
  }, [activeDoc?.id]);

  useEffect(() => {
    if (!token || !activeDoc?.id) return;
    const wsUrl = import.meta.env.VITE_WS_URL || 'http://localhost:4000';
    const socket = io(wsUrl, { auth: { token } });
    socket.emit('doc:join', activeDoc.id);
    socket.on('doc:updated', (payload) => {
      if (payload.id === activeDoc.id) {
        setTitle(payload.title);
        setPlainText(payload.plainText);
      }
    });
    return () => {
      socket.emit('doc:leave', activeDoc.id);
      socket.disconnect();
    };
  }, [token, activeDoc?.id]);

  const createMutation = useMutation({
    mutationFn: (docTitle) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/docs`, {
        method: 'POST',
        body: JSON.stringify({ title: docTitle, plainText: '' }),
      }),
    onSuccess: (res) => {
      setNewTitle('');
      setSelectedId(res.doc.id);
      queryClient.invalidateQueries({ queryKey: ['docs', activeWorkspaceId] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/docs/${activeDoc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title, plainText }),
      }),
    onSuccess: () => {
      setSavedNotice('Saved & synced');
      setTimeout(() => setSavedNotice(''), 2000);
      queryClient.invalidateQueries({ queryKey: ['docs', activeWorkspaceId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/docs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ['docs', activeWorkspaceId] });
    },
  });

  return (
    <div className="flex h-full">
      <div className="w-72 border-r border-slate-800 bg-slate-900/40 p-4 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-indigo-400" />
          <h1 className="text-sm font-bold">Workspace Docs</h1>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newTitle.trim()) createMutation.mutate(newTitle.trim());
          }}
          className="flex gap-1.5"
        >
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New doc title..."
            className="flex-1 min-w-0 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white"
            title="Create doc"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        <div className="flex-1 overflow-y-auto space-y-1">
          {docs.map((d) => (
            <div
              key={d.id}
              onClick={() => setSelectedId(d.id)}
              className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm cursor-pointer ${
                activeDoc?.id === d.id
                  ? 'bg-indigo-600/20 text-indigo-300 font-medium'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              <span className="truncate">{d.title}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteMutation.mutate(d.id);
                }}
                className="text-slate-500 hover:text-rose-400 ml-2"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {docs.length === 0 && <p className="text-xs text-slate-500">Create your first doc above.</p>}
        </div>
      </div>

      <div className="flex-1 p-6 flex flex-col gap-4">
        {!activeDoc ? (
          <div className="m-auto text-sm text-slate-500">Select or create a document to start writing.</div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="flex-1 text-2xl font-bold bg-transparent border-b border-transparent focus:border-slate-700 focus:outline-none pb-1"
              />
              <div className="flex items-center gap-3">
                {savedNotice && <span className="text-xs text-emerald-400">{savedNotice}</span>}
                <button
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
                >
                  <Save className="w-4 h-4" /> Save & Sync
                </button>
              </div>
            </div>
            <textarea
              value={plainText}
              onChange={(e) => setPlainText(e.target.value)}
              placeholder="Write meeting notes, specs, runbooks, or documentation..."
              className="flex-1 w-full rounded-xl border border-slate-800 bg-slate-900/50 p-5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </>
        )}
      </div>
    </div>
  );
}
