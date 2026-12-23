import { Link, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Scissors, Wifi, WifiOff } from 'lucide-react';
import { settingsApi } from '@/services/pos-api';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { PwaUpdateBanner } from '@/components/feedback/PwaUpdateBanner';
import { BottomNav } from '@/components/navigation/BottomNav';

export function AppLayout() {
  const isOnline = useOnlineStatus();
  const { data: settings } = useQuery({
    queryKey: ['shop-settings'],
    queryFn: ({ signal }) => settingsApi.get(signal),
  });

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-charcoal lg:pl-20">
      <header className="no-print safe-pt sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur-md">
        <div className="flex h-14 items-center justify-between gap-3 px-4 lg:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            {settings?.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.shopName}
                className="h-8 w-8 shrink-0 rounded-lg border border-line bg-white object-contain p-0.5"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-charcoal text-copper">
                <Scissors className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold tracking-tight text-charcoal">
                {settings?.shopName ?? 'Barber POS'}
              </div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-neutral-500">
                Staff Billing
              </div>
            </div>
          </Link>

          <span
            className={
              isOnline
                ? 'inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-semibold text-success'
                : 'inline-flex items-center gap-1.5 rounded-full bg-error-soft px-2.5 py-1 text-[11px] font-semibold text-error'
            }
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
        <OfflineBanner isOnline={isOnline} />
      </header>

      <main className="flex-1 px-4 pb-28 pt-4 lg:px-6 lg:pb-8">
        <div className="mx-auto max-w-5xl">
          <Outlet />
        </div>
      </main>

      <PwaUpdateBanner />
      <BottomNav />
    </div>
  );
}
