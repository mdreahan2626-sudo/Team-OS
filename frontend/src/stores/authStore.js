import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAuthStore = create(
  persist(
    (set) => ({
      token: null,
      user: null,
      workspaces: [],
      activeWorkspaceId: null,
      activeProjectId: null,
      setAuth: (token, user, workspaces) =>
        set((state) => ({
          token,
          user,
          workspaces,
          activeWorkspaceId:
            state.activeWorkspaceId && workspaces.some((w) => w.id === state.activeWorkspaceId)
              ? state.activeWorkspaceId
              : workspaces[0]?.id ?? null,
        })),
      setWorkspaces: (workspaces) =>
        set((state) => ({
          workspaces,
          activeWorkspaceId:
            state.activeWorkspaceId && workspaces.some((w) => w.id === state.activeWorkspaceId)
              ? state.activeWorkspaceId
              : workspaces[0]?.id ?? null,
        })),
      setActiveWorkspaceId: (id) => set({ activeWorkspaceId: id, activeProjectId: null }),
      setActiveProjectId: (id) => set({ activeProjectId: id }),
      logout: () =>
        set({
          token: null,
          user: null,
          workspaces: [],
          activeWorkspaceId: null,
          activeProjectId: null,
        }),
    }),
    {
      name: 'teamos-auth',
    }
  )
);
