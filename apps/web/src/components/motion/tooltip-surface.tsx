import { motion, useReducedMotion, type Variants } from 'motion/react';
import { type ComponentProps, forwardRef, type ReactNode } from 'react';
import { EASE_OUT } from '@/lib/ease';
import { cn } from '@/lib/utils';

const ENTER = { duration: 0.18, ease: EASE_OUT };
const EXIT = { duration: 0.12, ease: EASE_OUT };
const INSTANT = { duration: 0 };

const variants = (reduce: boolean): Variants => ({
  closed: (instant = false) => ({
    opacity: 0,
    scale: reduce ? 1 : 0.97,
    transition: instant ? INSTANT : EXIT,
  }),
  open: (instant = false) => ({
    opacity: 1,
    scale: 1,
    transition: instant ? INSTANT : ENTER,
  }),
});

export interface TooltipSurfaceProps
  extends Omit<ComponentProps<typeof motion.span>, 'children'> {
  children?: ReactNode;
  ready?: boolean;
  instant?: boolean;
}

export const TooltipSurface = forwardRef<HTMLSpanElement, TooltipSurfaceProps>(
  function TooltipSurface(
    { children, className, ready = true, instant = false, style, ...props },
    ref,
  ) {
    const reduce = useReducedMotion() ?? false;
    return (
      <motion.span
        ref={ref}
        role="tooltip"
        custom={instant}
        variants={variants(reduce)}
        initial="closed"
        animate={ready ? 'open' : 'closed'}
        exit="closed"
        style={{ transformOrigin: 'var(--tooltip-origin, center)', ...style }}
        className={cn(
          'block whitespace-nowrap rounded-[13px] border border-border bg-background px-3 py-1 text-xs font-medium text-foreground shadow-[0_8px_24px_-8px_rgb(0_0_0/0.16)]',
          className,
        )}
        {...props}
      >
        {children}
      </motion.span>
    );
  },
);
