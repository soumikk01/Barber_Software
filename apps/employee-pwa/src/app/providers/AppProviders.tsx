import React, { useCallback, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth-store';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { toast } from '@/stores/toast-store';
import { ToastContainer } from '@/components/feedback/ToastContainer';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
      networkMode: 'online',
    },
    mutations: {
      networkMode: 'online',
    },
  },
});

function OnlineSync() {
  const handleReconnect = useCallback(() => {
    toast.success('Back online — refreshing catalog and stock.');
    void queryClient.invalidateQueries({ queryKey: ['services'] });
    void queryClient.invalidateQueries({ queryKey: ['products'] });
    void queryClient.invalidateQueries({ queryKey: ['categories'] });
    void queryClient.invalidateQueries({ queryKey: ['shop-settings'] });
    void queryClient.invalidateQueries({ queryKey: ['my-dashboard'] });
  }, []);

  useOnlineStatus(handleReconnect);
  return null;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <QueryClientProvider client={queryClient}>
      <OnlineSync />
      {children}
      <ToastContainer />
    </QueryClientProvider>
  );
}
