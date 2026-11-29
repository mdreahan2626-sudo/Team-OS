import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, ExternalLink, Circle, Mail, Send, Reply } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

export function InboxPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeWorkspaceId } = useAuthStore();
  const [tab, setTab] = useState('notifications');
  const [folder, setFolder] = useState('INBOX');
  const [toAddress, setToAddress] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sendStatus, setSendStatus] = useState('');

  const { data: notifData, isLoading: notifLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch('/api/notifications'),
  });

  const { data: emailsData, isLoading: emailsLoading } = useQuery({
    queryKey: ['emails', activeWorkspaceId, folder],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/emails?folder=${folder}`),
    enabled: !!activeWorkspaceId && tab === 'email',
  });

  const { data: contactsData } = useQuery({
    queryKey: ['contacts', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/contacts`),
    enabled: !!activeWorkspaceId && tab === 'email',
  });

  const markReadMutation = useMutation({
    mutationFn: (id) => apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch('/api/notifications/read-all', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const sendEmailMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/emails/send`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setToAddress('');
      setSubject('');
      setBody('');
      setSendStatus('Message sent!');
      queryClient.invalidateQueries({ queryKey: ['emails', activeWorkspaceId] });
    },
    onError: (err) => setSendStatus(`Error: ${err.message}`),
  });

  const notifications = notifData?.notifications ?? [];
  const unreadCount = notifData?.unreadCount ?? 0;
  const emails = emailsData?.emails ?? [];
  const memberContacts = contactsData?.memberContacts ?? [];
  const sharedContacts = contactsData?.contacts ?? [];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
            {tab === 'notifications' ? (
              <Bell className="w-5 h-5 text-indigo-400" />
            ) : (
              <Mail className="w-5 h-5 text-indigo-400" />
            )}
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Inbox & Communications</h1>
            <p className="text-xs text-slate-400">
              Task/role notifications with contact details and team email messaging
            </p>
          </div>
        </div>

        <div className="flex rounded-lg bg-slate-900 border border-slate-800 p-0.5">
          <button
            onClick={() => setTab('notifications')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
              tab === 'notifications' ? 'bg-slate-800 text-white' : 'text-slate-400'
            }`}
          >
            <Bell className="w-3.5 h-3.5" /> Notifications ({unreadCount})
          </button>
          <button
            onClick={() => setTab('email')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
              tab === 'email' ? 'bg-slate-800 text-white' : 'text-slate-400'
            }`}
          >
            <Mail className="w-3.5 h-3.5" /> Email & Messages
          </button>
        </div>
      </div>

      {tab === 'notifications' ? (
        <div className="space-y-3">
          {unreadCount > 0 && (
            <div className="flex justify-end">
              <button
                onClick={() => markAllMutation.mutate()}
                disabled={markAllMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            </div>
          )}

          {notifLoading ? (
            <div className="text-sm text-slate-400">Loading notifications...</div>
          ) : notifications.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center space-y-2">
              <Bell className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-sm font-medium text-slate-300">No notifications yet</div>
              <p className="text-xs text-slate-500">
                When someone assigns you a task, adds you to a workspace with a role, or emails you, it will appear here with their shared contact details.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => {
                    if (!n.isRead) markReadMutation.mutate(n.id);
                    if (n.link) navigate(n.link);
                  }}
                  className={`rounded-xl border p-4 cursor-pointer transition flex items-start justify-between gap-4 ${
                    n.isRead
                      ? 'border-slate-800 bg-slate-900/40 hover:bg-slate-900/70'
                      : 'border-indigo-500/40 bg-indigo-950/20 hover:bg-indigo-950/30'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {!n.isRead && (
                        <Circle className="w-2.5 h-2.5 fill-indigo-400 text-indigo-400 shrink-0" />
                      )}
                      <span className="text-sm font-semibold text-slate-100">{n.title}</span>
                      {n.workspace?.name && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                          {n.workspace.name}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-300">{n.body}</p>
                    <div className="text-[11px] text-slate-500">
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                  {n.link && <ExternalLink className="w-4 h-4 text-slate-500 shrink-0 mt-1" />}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3 h-fit">
            <h2 className="text-sm font-semibold">Compose Email / Message</h2>
            {sendStatus && (
              <div className="text-xs px-3 py-2 rounded bg-indigo-500/10 border border-indigo-500/30 text-indigo-300">
                {sendStatus}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSendStatus('');
                sendEmailMutation.mutate({ toAddress, subject, body });
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs text-slate-400 mb-1">To (or quick-pick)</label>
                <input
                  type="email"
                  value={toAddress}
                  onChange={(e) => setToAddress(e.target.value)}
                  placeholder="teammate@company.com"
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
                  required
                />
                {(memberContacts.length > 0 || sharedContacts.length > 0) && (
                  <select
                    value=""
                    onChange={(e) => e.target.value && setToAddress(e.target.value)}
                    className="mt-1.5 w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300"
                  >
                    <option value="">Quick-pick from contacts...</option>
                    {memberContacts.map((m) => (
                      <option key={m.id} value={m.email}>
                        {m.name} ({m.email}) — {m.workspaceRole}
                      </option>
                    ))}
                    {sharedContacts
                      .filter((c) => c.email)
                      .map((c) => (
                        <option key={c.id} value={c.email}>
                          {c.name} ({c.email})
                        </option>
                      ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Subject</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Project sync / Task update"
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Message</label>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={4}
                  placeholder="Write your message..."
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={sendEmailMutation.isPending}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
              >
                <Send className="w-4 h-4" /> {sendEmailMutation.isPending ? 'Sending...' : 'Send'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <div className="flex gap-2">
              <button
                onClick={() => setFolder('INBOX')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  folder === 'INBOX'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-900 border border-slate-800 text-slate-400'
                }`}
              >
                Inbox
              </button>
              <button
                onClick={() => setFolder('SENT')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  folder === 'SENT'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-900 border border-slate-800 text-slate-400'
                }`}
              >
                Sent
              </button>
            </div>

            {emailsLoading ? (
              <div className="text-sm text-slate-400">Loading messages...</div>
            ) : emails.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-500">
                No messages in {folder.toLowerCase()}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {emails.map((em) => (
                  <div
                    key={em.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-100">{em.subject}</div>
                        <div className="text-xs text-slate-400">
                          From: <span className="text-slate-200">{em.fromAddress}</span> → To:{' '}
                          <span className="text-slate-200">{em.toAddress}</span>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setToAddress(folder === 'INBOX' ? em.fromAddress : em.toAddress);
                          setSubject(em.subject.startsWith('Re:') ? em.subject : `Re: ${em.subject}`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                      >
                        <Reply className="w-3 h-3" /> Reply
                      </button>
                    </div>
                    <p className="text-sm text-slate-300 whitespace-pre-wrap">{em.body}</p>
                    <div className="text-[11px] text-slate-500">
                      {new Date(em.receivedAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
