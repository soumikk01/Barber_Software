import type { ReactNode } from 'react';
import type { HeatCalendarMessages } from './messages';

export type HeatCalendarCell = {
  /** Zero-based week column, oldest week first. */
  w: number;
  /** Zero-based day row, Monday first. */
  d: number;
};

export interface HeatCalendarSelection {
  start: HeatCalendarCell;
  end?: HeatCalendarCell;
}

export interface HeatCalendarProps {
  unit?: string;
  weeks?: number;
  maxCount?: number;
  values?: number[][];
  endDate?: Date;
  color?: string;
  className?: string;
  children?: ReactNode;
  selection?: HeatCalendarSelection | null;
  defaultSelection?: HeatCalendarSelection | null;
  onSelectionChange?: (selection: HeatCalendarSelection | null) => void;
  /** Called when a user double-clicks a calendar cell. */
  onCellDoubleClick?: (cell: HeatCalendarCell, date: Date) => void;
  labels?: Partial<HeatCalendarMessages>;
}
