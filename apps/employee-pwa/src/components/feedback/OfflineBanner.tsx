import { WifiOff } from 'lucide-react';

export function OfflineBanner({ isOnline }: { isOnline: boolean }) {
  if (isOnline) return null;

  return (
    <div
      role="alert"
      className="no-print flex items-center gap-2.5 border-b border-error/20 bg-error-soft px-4 py-2.5 text-xs font-medium text-error"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>
        You are offline. Your unsaved cart is safely kept, but checkout and payment confirmation are
        disabled until you reconnect.
      </span>
    </div>
  );
}
