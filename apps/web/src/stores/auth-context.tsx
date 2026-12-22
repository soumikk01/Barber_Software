import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUser } from '@barber-pos/shared';
import { api, setAccessToken, setAuthExpiredHandler } from '@/lib/api-client';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearAuth = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await api.post<{ accessToken: string; user: AuthUser }>(
        '/auth/refresh',
        undefined,
        { skipAuth: true },
      );
      setAccessToken(data.accessToken);
      setUser(data.user);
    } catch {
      clearAuth();
    } finally {
      setIsLoading(false);
    }
  }, [clearAuth]);

  useEffect(() => {
    setAuthExpiredHandler(clearAuth);
    void refreshSession();
    return () => setAuthExpiredHandler(null);
  }, [clearAuth, refreshSession]);

  const login = useCallback(async (identifier: string, password: string) => {
    const data = await api.post<{ accessToken: string; user: AuthUser }>(
      '/auth/login',
      { identifier, password },
      { skipAuth: true },
    );
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', undefined, { skipAuth: true });
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
