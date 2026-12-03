import type { KnobControl } from '../schema/types';
import { useSliderControl } from './interaction';

/** Point at radius `r` (mm) and angle `deg` (0 = up, clockwise positive), relative to centre. */
export function polar(r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: r * Math.sin(rad), y: -r * Math.cos(rad) };
}

const fmt = (n: number): string => String(Math.round(n * 1000) / 1000);

/** SVG path for a clockwise arc at radius `r` between two angles (swapped when from > to). */
export function arcPath(r: number, fromDeg: number, toDeg: number): string {
  const a = Math.min(fromDeg, toDeg);
  const b = Math.max(fromDeg, toDeg);
  const p0 = polar(r, a);
  const p1 = polar(r, b);
  const large = b - a > 180 ? 1 : 0;
  return `M ${fmt(p0.x)} ${fmt(p0.y)} A ${fmt(r)} ${fmt(r)} 0 ${large} 1 ${fmt(p1.x)} ${fmt(p1.y)}`;
}

export function Knob({ control }: { control: KnobControl }) {
  const { norm, rootProps } = useSliderControl(control);
  const { x, y, size, sweepDeg, detents, label, tooltip } = control;

  const r = size / 2;
  const arcR = r + 1.1;
  const tickInner = arcR + 0.9;
  const tickOuter = arcR + 1.9;
  const start = -sweepDeg / 2;
  const angleAt = (n: number): number => start + n * sweepDeg;
  const angle = angleAt(norm);

  const firstDetent = detents[0];
  const originAngle = firstDetent ? angleAt(firstDetent.at) : start;
  const showValueArc = Math.abs(angle - originAngle) > 0.1;

  const pointerFrom = polar(r * 0.25, angle);
  const pointerTo = polar(r * 0.9, angle);

  return (
    <g {...rootProps}>
      {tooltip ? <title>{tooltip}</title> : null}
      <g transform={`translate(${x} ${y})`}>
        <circle className="focus-ring" r={r + 2.2} />
        <path
          d={arcPath(arcR, start, start + sweepDeg)}
          fill="none"
          stroke="var(--ctl-arc-track)"
          strokeWidth={0.6}
          strokeLinecap="round"
        />
        {showValueArc ? (
          <path
            d={arcPath(arcR, originAngle, angle)}
            fill="none"
            stroke="var(--ctl-arc)"
            strokeWidth={0.6}
            strokeLinecap="round"
          />
        ) : null}
        {detents.map((d) => {
          const a = angleAt(d.at);
          const p0 = polar(tickInner, a);
          const p1 = polar(tickOuter, a);
          return (
            <line
              key={d.at}
              x1={p0.x}
              y1={p0.y}
              x2={p1.x}
              y2={p1.y}
              stroke="var(--ctl-label)"
              strokeWidth={0.4}
              strokeLinecap="round"
            />
          );
        })}
        <circle r={r} fill="var(--ctl-cap)" stroke="var(--ctl-cap-hi)" strokeWidth={0.3} />
        <circle r={r * 0.78} fill="var(--ctl-body)" opacity={0.55} />
        <line
          x1={pointerFrom.x}
          y1={pointerFrom.y}
          x2={pointerTo.x}
          y2={pointerTo.y}
          stroke="var(--ctl-pointer)"
          strokeWidth={0.55}
          strokeLinecap="round"
        />
        {label ? (
          <text className="ctl-label" x={0} y={r + 3.2}>
            {label}
          </text>
        ) : null}
      </g>
    </g>
  );
}
