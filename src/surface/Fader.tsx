import type { ReactElement } from 'react';
import type { FaderControl } from '../schema/types';
import { useSliderControl } from './interaction';

type Orientation = FaderControl['orientation'];

const SLOT_W = 1.6;
const CAP_LONG = 9;
const CAP_SHORT = 5;
const TICK_COUNT = 11;
const TICK_GAP = 1.6;
const TICK_SHORT = 1.2;
const TICK_LONG = 2.2;
const FOCUS_MARGIN = 1.5;

/**
 * Offset in mm of the cap centre from the travel centre, along the travel axis.
 * Vertical: norm 1 is the top, so up is negative y. Horizontal: norm 1 is the right.
 */
export function capOffset(norm: number, length: number, orientation: Orientation): number {
  const t = (Math.min(1, Math.max(0, norm)) - 0.5) * length;
  return orientation === 'horizontal' ? t : -t;
}

export function Fader({ control }: { control: FaderControl }) {
  const { norm, rootProps } = useSliderControl(control);
  const { length, orientation, label, tooltip } = control;
  const horizontal = orientation === 'horizontal';

  // Geometry is drawn in a local frame (u along travel, v across), then mapped.
  const pt = (u: number, v: number): [number, number] => (horizontal ? [u, v] : [v, u]);
  const rect = (u: number, v: number, du: number, dv: number) => {
    const [x, y] = pt(u - du / 2, v - dv / 2);
    const w = horizontal ? du : dv;
    const h = horizontal ? dv : du;
    return { x, y, width: w, height: h };
  };

  const cap = capOffset(norm, length, orientation);
  const halfCap = CAP_LONG / 2;
  const reach = length / 2 + CAP_SHORT / 2;
  const across = Math.max(halfCap, TICK_GAP + TICK_LONG);

  const ticks: ReactElement[] = [];
  for (let i = 0; i < TICK_COUNT; i++) {
    // Tick position along travel: vertical 0% at bottom, horizontal 0% at left.
    const frac = i / (TICK_COUNT - 1);
    const u = horizontal ? (frac - 0.5) * length : (0.5 - frac) * length;
    const len = i === 0 || i === 5 || i === TICK_COUNT - 1 ? TICK_LONG : TICK_SHORT;
    for (const side of [-1, 1]) {
      const [x1, y1] = pt(u, side * TICK_GAP);
      const [x2, y2] = pt(u, side * (TICK_GAP + len));
      ticks.push(
        <line
          key={`${i}:${side}`}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="var(--ctl-arc-track)"
          strokeWidth={0.25}
        />,
      );
    }
  }

  const [l1x, l1y] = pt(cap, -halfCap);
  const [l2x, l2y] = pt(cap, halfCap);

  // Label sits below the track end (vertical) or below the track (horizontal).
  const labelY = horizontal ? 7.5 : length / 2 + 6;
  const hit = rect(0, 0, 2 * reach, 2 * across);
  const ring = rect(
    0,
    0,
    2 * reach + 2 * FOCUS_MARGIN,
    2 * Math.max(halfCap, TICK_GAP + TICK_LONG) + 2 * FOCUS_MARGIN,
  );

  return (
    <g {...rootProps} transform={`translate(${control.x} ${control.y})`}>
      {tooltip ? <title>{tooltip}</title> : null}
      <rect {...hit} fill="transparent" />
      <rect className="focus-ring" {...ring} rx={1.5} ry={1.5} />
      <rect
        {...rect(0, 0, length, SLOT_W)}
        rx={SLOT_W / 2}
        ry={SLOT_W / 2}
        fill="var(--ctl-body)"
      />
      {ticks}
      <rect
        {...rect(cap, 0, CAP_SHORT, CAP_LONG)}
        rx={0.8}
        ry={0.8}
        fill="var(--ctl-cap)"
        stroke="var(--ctl-cap-hi)"
        strokeWidth={0.3}
      />
      <line
        x1={l1x}
        y1={l1y}
        x2={l2x}
        y2={l2y}
        stroke="var(--ctl-pointer)"
        strokeWidth={0.5}
        strokeLinecap="round"
      />
      {label ? (
        <text className="ctl-label" x={0} y={labelY}>
          {label}
        </text>
      ) : null}
    </g>
  );
}
