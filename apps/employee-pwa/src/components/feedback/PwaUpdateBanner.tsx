import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaUpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError() {
      // Service worker registration skipped in unsupported environments
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="no-print fixed inset-x-3 bottom-24 z-[70] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-charcoal px-4 py-3 text-xs text-white shadow-xl lg:bottom-6"
    >
      <div className="flex items-center gap-2.5">
        <RefreshCw className="h-4 w-4 shrink-0 text-copper" />
        <span>A new version of Barber POS is ready.</span>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void updateServiceWorker(true)}
          className="rounded-lg bg-copper px-3 py-1.5 text-xs font-semibold text-white hover:bg-copper-hover"
        >
          Update
        </button>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label="Dismiss update banner"
          className="rounded-lg p-1.5 text-neutral-400 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
