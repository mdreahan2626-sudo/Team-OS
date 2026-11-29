import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar as CalendarIcon, Plus, MapPin, Trash2, Clock } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

export function CalendarPage() {
  const queryClient = useQueryClient();
  const { activeWorkspaceId } = useAuthStore();
  const [title, setTitle] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['calendar', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/calendar`),
    enabled: !!activeWorkspaceId,
  });

  const createMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/calendar`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setTitle('');
      setStartAt('');
      setEndAt('');
      setLocation('');
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['calendar', activeWorkspaceId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/calendar/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['calendar', activeWorkspaceId] }),
  });

  const events = data?.events ?? [];
  const taskDeadlines = data?.taskDeadlines ?? [];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-2.5 border-b border-slate-800 pb-4">
        <div className="h-9 w-9 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
          <CalendarIcon className="w-5 h-5 text-indigo-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight">Shared Team Calendar</h1>
          <p className="text-xs text-slate-400">
            Team events, meetings, and upcoming task deadlines in one timeline
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <h2 className="text-sm font-semibold">Schedule Event</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || !startAt || !endAt) return;
            createMutation.mutate({
              title: title.trim(),
              startAt: new Date(startAt).toISOString(),
              endAt: new Date(endAt).toISOString(),
              location: location.trim() || undefined,
              description: description.trim() || undefined,
            });
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event title *"
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            required
          />
          <input
            type="datetime-local"
            value={startAt}
            onChange={(e) => setStartAt(e.target.value)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            required
          />
          <input
            type="datetime-local"
            value={endAt}
            onChange={(e) => setEndAt(e.target.value)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            required
          />
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location / Meet link"
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Agenda / notes (optional)"
            className="sm:col-span-3 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-medium text-white"
          >
            <Plus className="w-4 h-4" /> Add Event
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
          <h2 className="text-sm font-semibold">Team Events ({events.length})</h2>
          {isLoading ? (
            <div className="text-sm text-slate-400">Loading...</div>
          ) : events.length === 0 ? (
            <p className="text-sm text-slate-500">No scheduled events yet.</p>
          ) : (
            <div className="space-y-2.5">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium text-sm text-slate-100">{ev.title}</div>
                    <button
                      onClick={() => deleteMutation.mutate(ev.id)}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-indigo-300">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(ev.startAt).toLocaleString()} → {new Date(ev.endAt).toLocaleTimeString()}
                  </div>
                  {ev.location && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <MapPin className="w-3.5 h-3.5" /> {ev.location}
                    </div>
                  )}
                  {ev.description && <p className="text-xs text-slate-400">{ev.description}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
          <h2 className="text-sm font-semibold">Upcoming Task Deadlines ({taskDeadlines.length})</h2>
          {taskDeadlines.length === 0 ? (
            <p className="text-sm text-slate-500">No open tasks have deadlines set.</p>
          ) : (
            <div className="space-y-2">
              {taskDeadlines.map((t) => (
                <Link
                  key={t.id}
                  to={`/tasks/${t.id}`}
                  className="flex items-center justify-between p-3 rounded-lg border border-slate-800 bg-slate-900 hover:border-slate-700"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">
                      <span className="text-xs font-mono text-indigo-400 mr-2">{t.key}</span>
                      {t.title}
                    </div>
                    <div className="text-xs text-slate-400">Assignee: {t.assignee}</div>
                  </div>
                  <div className="text-xs text-amber-300 shrink-0 ml-2">
                    {new Date(t.deadline).toLocaleDateString()}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
