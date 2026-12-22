import { ReportPreset } from '../constants/domain';

export const BUSINESS_TIMEZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns the current date parts in Asia/Kolkata (IST, UTC+05:30).
 */
export function getIstDateParts(date: Date = new Date()): {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  dayOfWeek: number; // 0 = Sun ... 6 = Sat
} {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay(),
  };
}

/**
 * Creates a UTC Date representing 00:00:00.000 IST for the given IST calendar date.
 */
export function istStartOfDay(year: number, month: number, day: number): Date {
  const utcMidnight = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  return new Date(utcMidnight - IST_OFFSET_MS);
}

/**
 * Creates a UTC Date representing 23:59:59.999 IST for the given IST calendar date.
 */
export function istEndOfDay(year: number, month: number, day: number): Date {
  const utcEnd = Date.UTC(year, month - 1, day, 23, 59, 59, 999);
  return new Date(utcEnd - IST_OFFSET_MS);
}

/**
 * Parses a YYYY-MM-DD string as IST start or end of day.
 */
export function parseIstDateString(dateStr: string, endOfDay = false): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid date string "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return endOfDay ? istEndOfDay(year, month, day) : istStartOfDay(year, month, day);
}

/**
 * Formats a Date into YYYY-MM-DD in IST.
 */
export function formatIstDateKey(date: Date = new Date()): string {
  const { year, month, day } = getIstDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Returns Indian April-to-March financial year label, e.g. "2026-27".
 */
export function getIndianFinancialYear(date: Date = new Date()): string {
  const { year, month } = getIstDateParts(date);
  if (month >= 4) {
    return `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
  }
  return `${year - 1}-${String(year % 100).padStart(2, '0')}`;
}

export interface DateRange {
  from: Date;
  to: Date;
  fromKey: string;
  toKey: string;
}

/**
 * Resolves a report preset into exact UTC instants aligned to Asia/Kolkata day boundaries.
 */
export function getIstDateRangeForPreset(
  preset: ReportPreset,
  customFrom?: string,
  customTo?: string,
  now: Date = new Date(),
): DateRange {
  const today = getIstDateParts(now);

  const shiftDays = (daysDelta: number): { year: number; month: number; day: number } => {
    const base = new Date(Date.UTC(today.year, today.month - 1, today.day + daysDelta));
    return {
      year: base.getUTCFullYear(),
      month: base.getUTCMonth() + 1,
      day: base.getUTCDate(),
    };
  };

  let startParts = { year: today.year, month: today.month, day: today.day };
  let endParts = { year: today.year, month: today.month, day: today.day };

  switch (preset) {
    case ReportPreset.TODAY:
      break;
    case ReportPreset.YESTERDAY:
      startParts = shiftDays(-1);
      endParts = shiftDays(-1);
      break;
    case ReportPreset.LAST_7_DAYS:
      startParts = shiftDays(-6);
      break;
    case ReportPreset.LAST_30_DAYS:
      startParts = shiftDays(-29);
      break;
    case ReportPreset.THIS_MONTH:
      startParts = { year: today.year, month: today.month, day: 1 };
      break;
    case ReportPreset.PREVIOUS_MONTH: {
      const prevMonthYear = today.month === 1 ? today.year - 1 : today.year;
      const prevMonth = today.month === 1 ? 12 : today.month - 1;
      const lastDay = new Date(Date.UTC(today.year, today.month - 1, 0)).getUTCDate();
      startParts = { year: prevMonthYear, month: prevMonth, day: 1 };
      endParts = { year: prevMonthYear, month: prevMonth, day: lastDay };
      break;
    }
    case ReportPreset.THIS_YEAR: {
      // Indian Financial Year: April 1 to today
      const fyStartYear = today.month >= 4 ? today.year : today.year - 1;
      startParts = { year: fyStartYear, month: 4, day: 1 };
      break;
    }
    case ReportPreset.CUSTOM: {
      if (customFrom && customTo) {
        const from = parseIstDateString(customFrom, false);
        const to = parseIstDateString(customTo, true);
        return { from, to, fromKey: customFrom, toKey: customTo };
      }
      startParts = shiftDays(-29);
      break;
    }
  }

  const from = istStartOfDay(startParts.year, startParts.month, startParts.day);
  const to = istEndOfDay(endParts.year, endParts.month, endParts.day);
  return {
    from,
    to,
    fromKey: `${startParts.year}-${String(startParts.month).padStart(2, '0')}-${String(startParts.day).padStart(2, '0')}`,
    toKey: `${endParts.year}-${String(endParts.month).padStart(2, '0')}-${String(endParts.day).padStart(2, '0')}`,
  };
}
