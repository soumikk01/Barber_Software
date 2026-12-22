import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { EASE_OUT, SPRING_PRESS } from '@/lib/ease';
import { cn } from '@/lib/utils';
import { useHeatCalendar } from './context';
import { DAYS, GAP, LIFT, MONTH_ROW, PITCH } from './utils';

export function HeatCalendarGrid({
  children,
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  const {
    weeks,
    reduce,
    canHover,
    pinned,
    step,
    settled,
    level,
    bucket,
    fill,
    count,
    dateOf,
    future,
    cols,
    clear,
    span,
    select,
    onCellDoubleClick,
    hot,
    hotMonth,
    setHover,
    gridRef,
    tooltipId,
    unit,
    t,
    formats,
  } = useHeatCalendar();

  return (
    <div
      ref={gridRef}
      className={cn('relative grid', className)}
      style={{
        width: weeks * PITCH - GAP,
        maxWidth: '100%',
        minWidth: weeks * 14,
        gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))`,
        gridTemplateRows: `${MONTH_ROW}px repeat(7, auto)`,
        gap: GAP,
      }}
      onPointerLeave={() => setHover(null)}
    >
      {cols.map((c) =>
        c.label ? (
          <span
            key={c.id}
            className={cn(
              'whitespace-nowrap text-[11px] leading-none transition-colors duration-200',
              hotMonth === c.m ? 'text-foreground' : 'text-muted-foreground',
            )}
            style={{ gridColumn: c.w + 1, gridRow: 1 }}
          >
            {c.label}
          </span>
        ) : null,
      )}
      {cols.map(({ id, w }) =>
        DAYS.map(({ id: dayId, d }) => {
          const date = dateOf(w, d);
          if (future(w, d)) return null;
          const v = level(w, d);
          const b = bucket(v);
          const i = w * 7 + d;
          const on = hot?.w === w && hot?.d === d;
          const isEnd = span
            ? i === span.lo || i === span.hi
            : pinned?.w === w && pinned?.d === d;
          const dim =
            (step !== null && step !== b) || (span !== null && (i < span.lo || i > span.hi));
          const dist = hot ? Math.max(Math.abs(hot.w - w), Math.abs(hot.d - d)) : 9;
          const lift =
            reduce || !canHover
              ? 1
              : dist === 0
                ? LIFT[0]
                : canHover && dist < LIFT.length
                  ? LIFT[dist]
                  : 1;

          return (
            <span
              key={`${id}-${dayId}`}
              className="relative block aspect-square w-full transition-opacity duration-200"
              style={{
                gridColumn: w + 1,
                gridRow: d + 2,
                opacity: dim ? 0.25 : 1,
                zIndex: lift > 1 ? LIFT.length - dist : 0,
              }}
            >
              <motion.button
                type="button"
                aria-label={
                  date
                    ? t('cell', { count: count(v), unit, date: formats.day.format(date) })
                    : t('cellUndated', { count: count(v), unit })
                }
                data-heat-cell={`${w}-${d}`}
                aria-pressed={isEnd}
                aria-describedby={on ? tooltipId : undefined}
                onPointerEnter={() => setHover({ w, d })}
                onFocus={() => setHover({ w, d })}
                onBlur={() => setHover(null)}
                onClick={() => select({ w, d })}
                onDoubleClick={() => {
                  if (date && onCellDoubleClick) onCellDoubleClick({ w, d }, date);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') clear();
                }}
                className="absolute -inset-0.5 block rounded-[5px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                whileTap={reduce ? undefined : { scale: 0.9, transition: SPRING_PRESS }}
              >
                <motion.span
                  className="pointer-events-none absolute inset-0.5 block rounded-[4px]"
                  style={{
                    background: fill(b),
                    boxShadow: isEnd
                      ? '0 0 0 2px var(--background), 0 0 0 3.5px var(--foreground)'
                      : 'none',
                    transition: 'box-shadow 150ms',
                  }}
                  initial={reduce ? false : { opacity: 0, scale: 0.4 }}
                  animate={
                    settled
                      ? {
                          opacity: 1,
                          scale: lift,
                          transition: { ...SPRING_PRESS, delay: Math.min(dist, 3) * 0.03 },
                        }
                      : {
                          opacity: 1,
                          scale: 1,
                          transition: reduce
                            ? { duration: 0 }
                            : { ...SPRING_PRESS, delay: Math.min((w + d) * 0.012, 0.7) },
                        }
                  }
                >
                  <AnimatePresence>
                    {on && !isEnd ? (
                      <motion.span
                        className="pointer-events-none absolute inset-0 block border-[1.5px]"
                        style={{
                          borderRadius: 'inherit',
                          borderColor: 'color-mix(in srgb, var(--foreground) 55%, transparent)',
                        }}
                        initial={reduce ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.12, ease: EASE_OUT }}
                      />
                    ) : null}
                  </AnimatePresence>
                </motion.span>
              </motion.button>
            </span>
          );
        }),
      )}
      {children}
    </div>
  );
}
