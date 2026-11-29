import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Sparkles, Send, Wrench, ListChecks, Loader2, Bot, User as UserIcon } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

const SUGGESTED_PROMPTS = [
  'Summarize what things I have to complete and all my pending work',
  'Which tasks are urgent or overdue right now?',
  'Give me a quick digest of all projects in this workspace',
  'Create a high priority task to review API security',
];

export function AiChatPage() {
  const { activeWorkspaceId } = useAuthStore();
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Hi! I am **TeamOS AI**. I can inspect your workspace tasks, summarize your pending work, find blockers, and even create or update tickets for you. Click **"Summarize Pending Work"** or ask anything below.',
      toolCalls: [],
      citations: [],
    },
  ]);
  const [input, setInput] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const { data: statusData } = useQuery({
    queryKey: ['ai-status', activeWorkspaceId],
    queryFn: () => apiFetch(`/api/workspaces/${activeWorkspaceId}/ai/status`),
    enabled: !!activeWorkspaceId,
  });

  const chatMutation = useMutation({
    mutationFn: (nextMessages) =>
      apiFetch(`/api/workspaces/${activeWorkspaceId}/ai/chat`, {
        method: 'POST',
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      }),
    onSuccess: (res) => {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          provider: res.provider,
          model: res.model,
          toolCalls: res.toolCalls || [],
          citations: res.citations || [],
        },
      ]);
    },
    onError: (err) => {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Error: ${err.message}`,
          toolCalls: [],
          citations: [],
        },
      ]);
    },
  });

  function sendPrompt(text) {
    const trimmed = text.trim();
    if (!trimmed || chatMutation.isPending) return;
    const next = [...messages, { role: 'user', content: trimmed }];
    setMessages(next);
    setInput('');
    // Exclude initial greeting from API history if desired, or send all user/assistant turns
    chatMutation.mutate(next.slice(1));
  }

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto p-6 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">TeamOS Agentic AI</h1>
            <p className="text-xs text-slate-400">
              Extracts pending tasks, summarizes priorities, and executes workspace actions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {statusData && (
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-slate-300">
              {statusData.geminiConfigured
                ? `Gemini (${statusData.geminiModel})`
                : statusData.ollamaReachable
                  ? `Ollama (${statusData.ollamaModel})`
                  : 'Local Fallback'}
            </span>
          )}
          <button
            onClick={() =>
              sendPrompt(
                'Summarize what things I have to complete and all my pending work, grouped by urgency and deadline.'
              )
            }
            disabled={chatMutation.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white disabled:opacity-50"
          >
            <ListChecks className="w-3.5 h-3.5" /> Summarize Pending Work
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'assistant' && (
              <div className="h-7 w-7 rounded-full bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-4 h-4 text-indigo-400" />
              </div>
            )}

            <div
              className={`max-w-[82%] rounded-xl px-4 py-3 text-sm space-y-2.5 ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-200'
              }`}
            >
              {msg.toolCalls?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-1 border-b border-slate-800">
                  {msg.toolCalls.map((tc, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-slate-800 text-indigo-300 font-mono"
                    >
                      <Wrench className="w-3 h-3" /> {tc.name}
                    </span>
                  ))}
                </div>
              )}

              <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>

              {msg.citations?.length > 0 && (
                <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-1.5">
                  {msg.citations.map((c) => (
                    <Link
                      key={c.id}
                      to={`/tasks/${c.id}`}
                      className="text-[11px] px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25"
                    >
                      {c.key}: {c.title}
                    </Link>
                  ))}
                </div>
              )}

              {msg.provider && (
                <div className="text-[10px] text-slate-500">
                  via {msg.provider} ({msg.model})
                </div>
              )}
            </div>

            {msg.role === 'user' && (
              <div className="h-7 w-7 rounded-full bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                <UserIcon className="w-4 h-4 text-slate-300" />
              </div>
            )}
          </div>
        ))}

        {chatMutation.isPending && (
          <div className="flex items-center gap-2 text-xs text-slate-400 pl-10">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
            Inspecting workspace tasks and generating summary...
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => sendPrompt(p)}
            disabled={chatMutation.isPending}
            className="text-xs px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
          >
            {p}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about pending work, deadlines, or tell AI to create a task..."
          className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={chatMutation.isPending || !input.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white disabled:opacity-50"
        >
          <Send className="w-4 h-4" /> Send
        </button>
      </form>
    </div>
  );
}
