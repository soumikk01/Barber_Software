import { useReducedMotion } from 'motion/react';
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useControllable } from '@/lib/hooks/use-controllable';
import { useHoverCapable } from '@/lib/hooks/use-hover-capable';
import { useLocale, useMessages } from '@/lib/i18n';
import { heatCalendarMessages } from './messages';
import type { HeatCalendarCell, HeatCalendarProps, HeatCalendarSelection } from './types';
import { addDays, CELL, dateFormats, EMPTY, GAP, MONTH_ROW, mondayOf, PITCH, STEPS, startOfDay } from './utils';

export function useHeatCalendarModel({
  unit,
  weeks = 16,
  maxCount = 14,
  values,
  endDate,
  color = 'var(--accent)',
  selection: controlledSelection,
  defaultSelection = null,
  onSelectionChange,
  onCellDoubleClick,
  labels,
}: HeatCalendarProps) {
  const t = useMessages('heatCalendar', heatCalendarMessages, labels);
  const { locale } = useLocale();
  const formats = useMemo(() => dateFormats(locale), [locale]);
  const reduce = useReducedMotion();
  const canHover = useHoverCapable();
  const [storedHover, setHover] = useState<HeatCalendarCell | null>(null);
  const [requestedSelection, setSelection, setInternalSelection] =
    useControllable<HeatCalendarSelection | null>(
      controlledSelection,
      defaultSelection,
      onSelectionChange,
    );
  const gridRef = useRef<HTMLDivElement>(null);
  const tooltipId = useId();
  const [step, setStep] = useState<number | null>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), reduce ? 0 : Math.min((weeks + 7) * 18 + 500, 1400));
    return () => clearTimeout(timer);
  }, [weeks, reduce]);

  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => setToday(startOfDay(new Date())), []);
  const end = useMemo(() => (endDate ? startOfDay(endDate) : today), [endDate, today]);
  const start = useMemo(() => (end ? addDays(mondayOf(end), -(weeks - 1) * 7) : null), [end, weeks]);

  const level = (w: number, d: number) => Math.max(0, Math.min(1, values?.[w]?.[d] ?? 0));
  const bucket = (v: number) => Math.min(4, Math.floor(v * 5));
  const fill = (b: number) => (b === 0 ? EMPTY : `color-mix(in srgb, ${color} ${STEPS[b]}%, transparent)`);
  const count = (v: number) => Math.round(v * maxCount);
  const dateOf = (w: number, d: number) => (start ? addDays(start, w * 7 + d) : null);
  const future = (w: number, d: number) => {
    const date = dateOf(w, d);
    return end !== null && date !== null && date > end;
  };

  const validCell = (cell: HeatCalendarCell) =>
    Number.isInteger(cell.w) &&
    Number.isInteger(cell.d) &&
    cell.w >= 0 &&
    cell.w < weeks &&
    cell.d >= 0 &&
    cell.d < 7 &&
    !future(cell.w, cell.d);

  const selection =
    requestedSelection &&
    validCell(requestedSelection.start) &&
    (!requestedSelection.end || validCell(requestedSelection.end))
      ? requestedSelection
      : null;
  if (requestedSelection && !selection && controlledSelection === undefined) {
    setInternalSelection(null);
  }

  const pinned = selection?.start ?? null;
  const spanEnd = selection?.end ?? null;
  const hover = storedHover && validCell(storedHover) ? storedHover : null;
  if (storedHover && !hover) setHover(null);

  const cols = useMemo(() => {
    const list = Array.from({ length: weeks }, (_, w) => {
      const date = start ? addDays(start, w * 7) : null;
      const m = date ? date.getUTCMonth() : -1;
      const fresh =
        start !== null &&
        date !== null &&
        (w === 0 || addDays(start, (w - 1) * 7).getUTCMonth() !== m);
      return { id: `w${w}`, w, m, label: fresh && date ? formats.month.format(date) : null };
    });
    if (list[1]?.label || list[2]?.label) list[0].label = null;
    return list;
  }, [start, weeks, formats]);

  const idx = (c: HeatCalendarCell) => c.w * 7 + c.d;
  const clear = () => {
    setSelection(null);
  };
  const spanTo = spanEnd ?? (pinned ? (hover ?? pinned) : null);
  const span =
    pinned && spanTo
      ? { lo: Math.min(idx(pinned), idx(spanTo)), hi: Math.max(idx(pinned), idx(spanTo)) }
      : null;
  let spanTotal = 0;
  if (span) {
    for (let i = span.lo; i <= span.hi; i++) {
      if (future(Math.floor(i / 7), i % 7)) break;
      spanTotal += count(level(Math.floor(i / 7), i % 7));
    }
  }
  const select = (cell: HeatCalendarCell) => {
    if (spanEnd) {
      clear();
    } else if (pinned && idx(pinned) === idx(cell)) {
      setSelection(null);
    } else if (pinned) {
      setSelection({ start: pinned, end: cell });
    } else {
      setSelection({ start: cell });
    }
  };

  const hot = hover ?? spanEnd ?? pinned;
  const tip = spanEnd ?? hover ?? pinned;
  const tipDate = tip ? dateOf(tip.w, tip.d) : null;
  const hotMonth = hot ? (dateOf(hot.w, hot.d)?.getUTCMonth() ?? null) : null;
  const tipX = tip ? tip.w * PITCH + CELL / 2 : 0;
  const tipY = tip ? MONTH_ROW + GAP + tip.d * PITCH : 0;
  const tooltip =
    tip && tipDate
      ? {
          date: tipDate,
          count: count(level(tip.w, tip.d)),
          total: spanTotal,
          startDate: start && span ? addDays(start, span.lo) : tipDate,
          endDate: start && span ? addDays(start, span.hi) : tipDate,
          days: span ? span.hi - span.lo + 1 : 1,
        }
      : null;

  return {
    unit: unit ?? t('unit'),
    t,
    formats,
    weeks,
    reduce,
    canHover,
    hover,
    pinned,
    spanEnd,
    step,
    setStep,
    settled,
    start,
    end,
    level,
    bucket,
    fill,
    count,
    dateOf,
    future,
    cols,
    clear,
    span,
    spanTotal,
    select,
    hot,
    tip,
    tipDate,
    hotMonth,
    tipX,
    tipY,
    setHover,
    gridRef,
    tooltipId,
    tooltip,
    selection,
    setSelection,
    onCellDoubleClick,
  };
}

export const HeatCalendarContext = createContext<ReturnType<typeof useHeatCalendarModel> | null>(
  null,
);

export function useHeatCalendar() {
  const context = useContext(HeatCalendarContext);
  if (!context) throw new Error('HeatCalendar parts must be inside HeatCalendar');
  return context;
}
