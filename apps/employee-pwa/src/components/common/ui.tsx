import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'copper' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper focus-visible:ring-offset-1',
        variant === 'primary' && 'bg-charcoal text-canvas hover:bg-soft-black',
        variant === 'copper' && 'bg-copper text-white hover:bg-copper-hover shadow-sm',
        variant === 'outline' && 'border border-line bg-white text-charcoal hover:bg-canvas',
        variant === 'ghost' && 'text-charcoal hover:bg-line/60',
        variant === 'danger' && 'bg-error text-white hover:bg-red-700',
        size === 'sm' && 'min-h-[36px] px-3 text-xs',
        size === 'md' && 'min-h-[44px] px-4 text-sm',
        size === 'lg' && 'min-h-[50px] px-5 text-base',
        size === 'icon' && 'h-11 w-11 shrink-0 p-0',
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex min-h-[44px] w-full rounded-xl border border-line bg-white px-3.5 text-sm text-charcoal placeholder:text-neutral-400 transition-colors focus-visible:border-copper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/20 disabled:bg-canvas disabled:opacity-60',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export function Label({
  className,
  children,
  htmlFor,
  required,
}: {
  className?: string;
  children: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn('mb-1.5 block text-xs font-medium text-neutral-600', className)}
    >
      {children}
      {required && <span className="ml-0.5 text-error">*</span>}
    </label>
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-2xl border border-line bg-white shadow-card', className)}
      {...props}
    />
  );
}

export function Badge({
  variant = 'neutral',
  className,
  children,
}: {
  variant?: 'neutral' | 'success' | 'error' | 'copper';
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        variant === 'neutral' && 'bg-line/70 text-neutral-700',
        variant === 'success' && 'bg-success-soft text-success',
        variant === 'error' && 'bg-error-soft text-error',
        variant === 'copper' && 'bg-copper-soft text-copper',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-line/80', className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-canvas text-neutral-400">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-sm font-semibold text-charcoal">{title}</h3>
      <p className="mt-1 max-w-xs text-xs text-neutral-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-error/20 bg-error-soft px-5 py-8 text-center"
    >
      <AlertCircle className="mb-2 h-6 w-6 text-error" />
      <p className="text-sm font-medium text-error">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Try Again
        </Button>
      )}
    </div>
  );
}
