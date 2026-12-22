import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NumberTicker } from '@/components/motion/number-ticker';
import { EASE_OUT } from '@/lib/ease';
import { cn } from '@/lib/utils';
import { useHeatCalendar } from './context';

type TooltipPosition = {
  left: number;
  top: number;
  placement: 'top' | 'bottom';
  arrowOffset: number;
};

const VIEWPORT_MARGIN = 12;
const ANCHOR_OFFSET = 10;
const TOP_FLIP_THRESHOLD = 110;
const ARROW_EDGE_INSET = 18;
const DEFAULT_HALF_WIDTH = 115;

export function HeatCalendarTooltip({
  children,
  className,
}: {
  children?:
    | ReactNode
    | ((data: NonNullable<ReturnType<typeof useHeatCalendar>['tooltip']>) => ReactNode);
  className?: string;
}) {
  const { gridRef, tooltipId, tip, tooltip, reduce, unit, t, formats } = useHeatCalendar();
  const popupRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<TooltipPosition | null>(null);

  const isOpen = tip !== null && tooltip !== null;

  const updatePosition = useCallback(() => {
    if (!tip || !gridRef.current) {
      setPosition(null);
      return;
    }

    const anchor = gridRef.current.querySelector<HTMLElement>(
      `[data-heat-cell="${tip.w}-${tip.d}"]`,
    );
    if (!anchor) {
      setPosition(null);
      return;
    }

    const rect = anchor.getBoundingClientRect();
    const placement: 'top' | 'bottom' = rect.top < TOP_FLIP_THRESHOLD ? 'bottom' : 'top';
    const top = placement === 'top' ? rect.top - ANCHOR_OFFSET : rect.bottom + ANCHOR_OFFSET;

    const cellCenterX = rect.left + rect.width / 2;
    const measuredWidth = popupRef.current?.offsetWidth ?? 0;
    const halfWidth = measuredWidth > 0 ? measuredWidth / 2 : DEFAULT_HALF_WIDTH;
    const minLeft = VIEWPORT_MARGIN + halfWidth;
    const maxLeft = window.innerWidth - VIEWPORT_MARGIN - halfWidth;
    const left =
      maxLeft >= minLeft
        ? Math.min(Math.max(cellCenterX, minLeft), maxLeft)
        : window.innerWidth / 2;

    const maxArrowOffset = Math.max(0, halfWidth - ARROW_EDGE_INSET);
    const arrowOffset = Math.min(
      Math.max(cellCenterX - left, -maxArrowOffset),
      maxArrowOffset,
    );

    setPosition((prev) =>
      prev &&
      prev.left === left &&
      prev.top === top &&
      prev.placement === placement &&
      prev.arrowOffset === arrowOffset
        ? prev
        : { left, top, placement, arrowOffset },
    );
  }, [gridRef, tip]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }

    updatePosition();
    // Re-measure once after the portal node mounts so clamping uses exact width.
    const rafId = window.requestAnimationFrame(updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen, updatePosition, tooltip?.days, tooltip?.total, tooltip?.count]);

  if (typeof document === 'undefined') return null;

  const content =
    tooltip &&
    (typeof children === 'function'
      ? children(tooltip)
      : (children ?? (
          <>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <NumberTicker
                value={tooltip.days > 1 ? tooltip.total : tooltip.count}
                duration={0.35}
                startOnView={false}
              />{' '}
              {unit}
            </span>
            <span className="text-muted-foreground">
              {tooltip.days > 1 && tooltip.startDate && tooltip.endDate
                ? t('range', {
                    start: formats.range.format(tooltip.startDate),
                    end: formats.range.format(tooltip.endDate),
                  })
                : formats.day.format(tooltip.date)}
            </span>
            {tooltip.days > 1 ? (
              <span className="text-muted-foreground">{t('days', { days: tooltip.days })}</span>
            ) : null}
          </>
        )));

  return createPortal(
    <AnimatePresence>
      {isOpen && position ? (
        <div
          className="pointer-events-none fixed z-[9999]"
          style={{
            left: position.left,
            top: position.top,
            transform:
              position.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
          }}
        >
          <motion.div
            ref={popupRef}
            id={tooltipId}
            role="tooltip"
            initial={
              reduce
                ? false
                : { opacity: 0, y: position.placement === 'top' ? 5 : -5, scale: 0.96 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: position.placement === 'top' ? 3 : -3,
              scale: 0.97,
              transition: { duration: 0.1, ease: EASE_OUT },
            }}
            transition={reduce ? { duration: 0 } : { duration: 0.15, ease: EASE_OUT }}
            className={cn(
              'relative flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/80 bg-white/75 px-3.5 py-2.5 text-foreground backdrop-blur-xl backdrop-saturate-150',
              'ring-1 ring-zinc-900/[0.07] shadow-[0_18px_42px_-12px_rgba(24,24,27,0.22),0_4px_12px_-4px_rgba(24,24,27,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]',
              className,
            )}
          >
            {/* Subtle top glass specular sheen */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-2xl bg-gradient-to-b from-white/55 to-transparent"
            />
            <div className="relative z-10 w-full">{content}</div>
            {/* Frosted directional arrow notch */}
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-white/80 backdrop-blur-xl',
                position.placement === 'top'
                  ? '-bottom-[5px] border-b border-r border-white/80 shadow-[2px_2px_4px_rgba(24,24,27,0.06)]'
                  : '-top-[5px] border-l border-t border-white/80 shadow-[-1px_-1px_3px_rgba(24,24,27,0.05)]',
              )}
              style={{ left: `calc(50% + ${position.arrowOffset}px)` }}
            />
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
