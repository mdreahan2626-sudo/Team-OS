import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search as SearchIcon } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

export function SearchPage() {
  const { activeWorkspaceId } = useAuthStore();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');

  const { data, isFetching } = useQuery({
    queryKey: ['search', activeWorkspaceId, submitted],
    queryFn: () =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/search?q=${encodeURIComponent(submitted)}`),
    enabled: !!activeWorkspaceId && !!submitted.trim(),
  });

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-2.5">
        <SearchIcon className="w-5 h-5 text-indigo-400" />
        <h1 className="text-xl font-bold tracking-tight">Workspace Search</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(query.trim());
        }}
        className="flex gap-2"
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search across tasks, docs, comments, contacts, and emails..."
          className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
        >
          Search
        </button>
      </form>

      {isFetching && <div className="text-sm text-slate-400">Searching workspace...</div>}

      {data && (
        <div className="space-y-6">
          <Section title={`Tasks (${data.tasks.length})`}>
            {data.tasks.map((t) => (
              <Link
                key={t.id}
                to={`/tasks/${t.id}`}
                className="block p-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700"
              >
                <span className="text-xs font-mono text-indigo-400 mr-2">
                  {t.project?.key}-{t.number}
                </span>
                <span className="text-sm font-medium">{t.title}</span>
              </Link>
            ))}
          </Section>

          <Section title={`Docs (${data.docs.length})`}>
            {data.docs.map((d) => (
              <Link
                key={d.id}
                to="/docs"
                className="block p-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700"
              >
                <div className="text-sm font-medium">{d.title}</div>
                <div className="text-xs text-slate-400 truncate">{d.plainText}</div>
              </Link>
            ))}
          </Section>

          <Section title={`Comments (${data.comments.length})`}>
            {data.comments.map((c) => (
              <Link
                key={c.id}
                to={`/tasks/${c.task.id}`}
                className="block p-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700"
              >
                <div className="text-xs text-indigo-400">
                  {c.task.project?.key}-{c.task.number}: {c.task.title}
                </div>
                <div className="text-sm text-slate-300">{c.body}</div>
              </Link>
            ))}
          </Section>

          <Section title={`Contacts (${data.contacts.length})`}>
            {data.contacts.map((c) => (
              <div key={c.id} className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-sm">
                <span className="font-medium">{c.name}</span> — {c.email || c.company || c.role}
              </div>
            ))}
          </Section>

          <Section title={`Emails (${data.emails.length})`}>
            {data.emails.map((em) => (
              <Link
                key={em.id}
                to="/inbox"
                className="block p-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700"
              >
                <div className="text-sm font-medium">{em.subject}</div>
                <div className="text-xs text-slate-400">
                  {em.fromAddress} → {em.toAddress}
                </div>
              </Link>
            ))}
          </Section>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }) {
  if (!children || children.length === 0) return null;
  return (
    <div className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</h2>
      <div className="space-y-2">{children}</div>
    </div>
  );
}
