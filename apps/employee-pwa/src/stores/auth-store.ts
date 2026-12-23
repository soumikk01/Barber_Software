import { create } from 'zustand';
import { Permission, Role, type AuthUser } from '@barber-pos/shared';
import {
  apiGet,
  apiPost,
  refreshAccessToken,
  setAccessToken,
  setSessionExpiredHandler,
} from '@/lib/axios';

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isBootstrapping: boolean;
  sessionMessage: string | null;
  hasPermission: (permission: Permission) => boolean;
  clearSessionMessage: () => void;
  bootstrap: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  setSessionExpiredHandler((reason) => {
    setAccessToken(null);
    set({
      user: null,
      isAuthenticated: false,
      isBootstrapping: false,
      sessionMessage: reason ?? 'Session expired. Please sign in again.',
    });
  });

  return {
    user: null,
    isAuthenticated: false,
    isBootstrapping: true,
    sessionMessage: null,

    hasPermission: (permission) => {
      const user = get().user;
      if (!user) return false;
      if (user.role === Role.OWNER) return true;
      return user.permissions.includes(permission);
    },

    clearSessionMessage: () => set({ sessionMessage: null }),

    bootstrap: async () => {
      try {
        const refreshed = await refreshAccessToken();
        if (refreshed?.user) {
          setAccessToken(refreshed.accessToken);
          set({
            user: refreshed.user,
            isAuthenticated: true,
            isBootstrapping: false,
          });
          return;
        }
      } catch {
        // Ignore bootstrap failure; user will see login screen
      }
      setAccessToken(null);
      set({ user: null, isAuthenticated: false, isBootstrapping: false });
    },

    login: async (identifier, password) => {
      const res = await apiPost<{ accessToken: string; user: AuthUser }>(
        '/auth/login',
        { identifier, password },
        { skipAuth: true },
      );
      setAccessToken(res.accessToken);
      set({
        user: res.user,
        isAuthenticated: true,
        isBootstrapping: false,
        sessionMessage: null,
      });
      return res.user;
    },

    logout: async () => {
      try {
        await apiPost('/auth/logout', undefined, { skipAuth: true });
      } catch {
        // Even if network fails, clear client auth state
      } finally {
        setAccessToken(null);
        set({ user: null, isAuthenticated: false, sessionMessage: null });
      }
    },

    refreshUser: async () => {
      const user = await apiGet<AuthUser>('/auth/me');
      set({ user, isAuthenticated: true });
    },
  };
});
