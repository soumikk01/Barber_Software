import { useIsPresent } from 'motion/react';
import {
  type CSSProperties,
  forwardRef,
  type MutableRefObject,
  type ReactNode,
  useCallback,
  useState,
} from 'react';
import { type TooltipSide, useTooltipPosition } from './use-position';

type PositionProps = Parameters<typeof useTooltipPosition>[0];

export function TooltipPositioner({
  children,
  ...position
}: Omit<PositionProps, 'open' | 'onPosition'> & {
  children: (ready: boolean, present: boolean, side: TooltipSide) => ReactNode;
}) {
  const present = useIsPresent();
  const [ready, setReady] = useState(false);
  const [clipped, setClipped] = useState(false);
  const [side, setSide] = useState<TooltipSide>(position.side);
  const onPosition = useCallback((placed: TooltipSide, isClipped: boolean) => {
    setReady(true);
    setClipped(isClipped);
    setSide(placed);
  }, []);
  useTooltipPosition({ ...position, open: present, onPosition });
  const inertProp = !present ? ({ inert: '' } as Record<string, string>) : {};
  return (
    <span
      ref={position.floatingRef as MutableRefObject<HTMLSpanElement | null>}
      {...inertProp}
      aria-hidden={!present || undefined}
      className="pointer-events-none fixed left-0 top-0 z-[9999] w-max"
      style={{ visibility: ready && !clipped ? 'visible' : 'hidden', maxWidth: 'calc(100vw - 16px)' }}
    >
      {children(ready, present, side)}
    </span>
  );
}

const ARROW: Record<TooltipSide, { path: string; style: CSSProperties }> = {
  top: { path: 'M0 6L6 12L12 6', style: { top: 'calc(100% - 6px)' } },
  bottom: { path: 'M0 6L6 0L12 6', style: { bottom: 'calc(100% - 6px)' } },
  left: { path: 'M6 0L12 6L6 12', style: { left: 'calc(100% - 6px)' } },
  right: { path: 'M6 0L0 6L6 12', style: { right: 'calc(100% - 6px)' } },
};

export const TooltipArrow = forwardRef<SVGSVGElement, { side: TooltipSide }>(
  function TooltipArrow({ side }, ref) {
    const { path, style } = ARROW[side];
    return (
      <svg
        ref={ref}
        aria-hidden="true"
        width="12"
        height="12"
        viewBox="0 0 12 12"
        className="pointer-events-none absolute overflow-visible"
        style={style}
      >
        <path
          data-arrow-fill=""
          d={`${path}Z`}
          style={{ fill: 'var(--tooltip-arrow-fill, transparent)' }}
        />
        <path
          data-arrow-stroke=""
          d={path}
          fill="none"
          strokeWidth="1"
          style={{ stroke: 'var(--tooltip-arrow-stroke, transparent)' }}
        />
      </svg>
    );
  },
);
