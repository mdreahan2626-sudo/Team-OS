import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Kanban,
  FileText,
  Calendar,
  Users,
  Inbox,
  Sparkles,
  Search,
  Settings,
  LogOut,
  Wifi,
  WifiOff,
  Layers,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { apiFetch } from '../api/client';
import { useAuthStore } from '../stores/authStore';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/board', label: 'Board & Tasks', icon: Kanban },
  { to: '/docs', label: 'Docs', icon: FileText },
  { to: '/calendar', label: 'Calendar', icon: Calendar },
  { to: '/contacts', label: 'Contacts', icon: Users },
  { to: '/inbox', label: 'Inbox', icon: Inbox },
  { to: '/ai', label: 'AI Chat', icon: Sparkles },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Layout() {
  const queryClient = useQueryClient();
  const { token, user, workspaces, activeWorkspaceId, setActiveWorkspaceId, logout } = useAuthStore();
  const [online, setOnline] = useState(navigator.onLine);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch('/api/notifications'),
    enabled: !!token,
    refetchInterval: 30_000,
  });

  const unreadCount = notifData?.unreadCount ?? 0;

  useEffect(() => {
    if (!token) return;
    const wsUrl = import.meta.env.VITE_WS_URL || 'http://localhost:4000';
    const socket = io(wsUrl, { auth: { token } });
    socket.on('notification:new', () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });
    return () => socket.disconnect();
  }, [token, queryClient]);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100">
      <aside className="w-64 shrink-0 border-r border-slate-800 bg-slate-900/60 flex flex-col">
        <div className="p-4 border-b border-slate-800 flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <div className="font-semibold text-sm tracking-tight">TeamOS</div>
            <div className="text-[11px] text-slate-400">AI Team Workspace</div>
          </div>
        </div>

        <div className="p-3 border-b border-slate-800">
          <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
            Workspace
          </label>
          <select
            value={activeWorkspaceId ?? ''}
            onChange={(e) => setActiveWorkspaceId(e.target.value)}
            className="w-full rounded-md bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.role})
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors ${
                  isActive
                    ? 'bg-indigo-600/20 text-indigo-300 font-medium'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="flex-1">{label}</span>
              {to === '/inbox' && unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-indigo-600 text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs px-1">
            <span className="flex items-center gap-1.5 text-slate-400">
              {online ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-amber-400">Offline</span>
                </>
              )}
            </span>
            <span className="text-slate-500 text-[11px]">{activeWorkspace?.role}</span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-medium truncate">{user?.name}</div>
              <div className="text-[11px] text-slate-400 truncate">{user?.email}</div>
            </div>
            <button
              onClick={logout}
              title="Sign out"
              className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-slate-800"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto bg-slate-950">
        <Outlet />
      </main>
    </div>
  );
}
