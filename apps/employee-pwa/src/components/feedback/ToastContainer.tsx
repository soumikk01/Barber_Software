import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '@/stores/toast-store';
import { cn } from '@/lib/utils';

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="no-print pointer-events-none fixed inset-x-0 top-3 z-[80] flex flex-col items-center gap-2 px-4 safe-pt"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cn(
            'pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium shadow-lg backdrop-blur-md',
            t.tone === 'success' && 'border-success/25 bg-charcoal text-white',
            t.tone === 'error' && 'border-error/30 bg-error text-white',
            t.tone === 'warning' && 'border-copper/40 bg-soft-black text-white',
            t.tone === 'info' && 'border-line bg-white text-charcoal',
          )}
        >
          {t.tone === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-green-400" />}
          {t.tone === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-white" />}
          {t.tone === 'warning' && <AlertCircle className="h-4 w-4 shrink-0 text-copper" />}
          {t.tone === 'info' && <Info className="h-4 w-4 shrink-0 text-copper" />}
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
