import type { ButtonControl } from '../schema/types';
import { useButtonControl } from './interaction';

const CORNER = 1.2;
const FOCUS_MARGIN = 1.2;

/** A rounded-square cap with an LED window; toggling/momentary behaviour lives in the hook. */
export function Button({ control }: { control: ButtonControl }) {
  const { on, rootProps } = useButtonControl(control);
  const s = control.size;
  const half = s / 2;
  const ledW = s * 0.6;
  const ledH = s * 0.22;
  const ledY = -s * 0.1 - ledH / 2;
  const ledFill = on ? `var(--led-${control.color})` : 'var(--led-off)';

  return (
    <g {...rootProps} transform={`translate(${control.x} ${control.y})`}>
      {control.tooltip ? <title>{control.tooltip}</title> : null}
      <rect
        className="focus-ring"
        x={-half - FOCUS_MARGIN}
        y={-half - FOCUS_MARGIN}
        width={s + 2 * FOCUS_MARGIN}
        height={s + 2 * FOCUS_MARGIN}
        rx={CORNER + FOCUS_MARGIN}
      />
      <rect
        x={-half}
        y={-half}
        width={s}
        height={s}
        rx={CORNER}
        fill="var(--ctl-cap)"
        stroke="var(--ctl-cap-hi)"
        strokeWidth={0.3}
      />
      {on ? (
        <rect
          x={-ledW / 2 - 0.5}
          y={ledY - 0.5}
          width={ledW + 1}
          height={ledH + 1}
          rx={0.8}
          fill={ledFill}
          opacity={0.35}
        />
      ) : null}
      <rect x={-ledW / 2} y={ledY} width={ledW} height={ledH} rx={0.5} fill={ledFill} />
      {control.label ? (
        <text className="ctl-label" x={0} y={half + 3}>
          {control.label}
        </text>
      ) : null}
    </g>
  );
}
