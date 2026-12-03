import type { ChoiceControl } from '../schema/types';
import { useChoiceControl } from './interaction';

const GAP = 2.5;
const CORNER = 1.2;
const FOCUS_MARGIN = 1.2;
const SLOT_THICKNESS = 3;
const LEVER_W = 3.5;
const LEVER_H = 4;

/**
 * Centre offsets (mm) of `count` positions spread over `span`, symmetric about 0.
 * First = -span/2, last = +span/2; a single position sits at 0.
 */
export function positionOffsets(count: number, span: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(-span / 2 + (span * i) / (count - 1));
  return out;
}

/** Button groups and multi-position switches. */
export function Choice({ control }: { control: ChoiceControl }) {
  const { index, select, rootProps } = useChoiceControl(control);
  const horizontal = control.orientation === 'horizontal';
  const count = control.positions.length;
  const s = control.size;
  const transform = `translate(${control.x} ${control.y})`;
  const title = control.tooltip ? <title>{control.tooltip}</title> : null;

  if (control.type === 'button-group') {
    const span = (count - 1) * (s + GAP);
    const offsets = positionOffsets(count, span);
    const half = s / 2;
    const ringW = horizontal ? span + s : s;
    const ringH = horizontal ? s : span + s;
    return (
      <g {...rootProps} transform={transform}>
        {title}
        <rect
          className="focus-ring"
          x={-ringW / 2 - FOCUS_MARGIN}
          y={-ringH / 2 - FOCUS_MARGIN}
          width={ringW + 2 * FOCUS_MARGIN}
          height={ringH + 2 * FOCUS_MARGIN}
          rx={CORNER + FOCUS_MARGIN}
        />
        {control.positions.map((p, i) => {
          const o = offsets[i] ?? 0;
          const cx = horizontal ? o : 0;
          const cy = horizontal ? 0 : o;
          const lit = i === index;
          const ledW = s * 0.6;
          const ledH = s * 0.22;
          const ledY = -s * 0.1 - ledH / 2;
          const ledFill = lit ? 'var(--led-amber)' : 'var(--led-off)';
          return (
            <g key={p.value} transform={`translate(${cx} ${cy})`} onPointerDown={() => select(i)}>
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
              {lit ? (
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
              {p.label ? (
                <text className="ctl-label" x={0} y={half + 3}>
                  {p.label}
                </text>
              ) : null}
            </g>
          );
        })}
        {control.label ? (
          <text className="ctl-label" x={0} y={(horizontal ? -s / 2 : -span / 2 - s / 2) - 3}>
            {control.label}
          </text>
        ) : null}
      </g>
    );
  }

  // switch
  const offsets = positionOffsets(count, s);
  const step = count > 1 ? s / (count - 1) : s;
  const selected = offsets[index] ?? 0;
  const slotW = horizontal ? s : SLOT_THICKNESS;
  const slotH = horizontal ? SLOT_THICKNESS : s;
  const leverW = horizontal ? LEVER_W : LEVER_H;
  const leverH = horizontal ? LEVER_H : LEVER_W;
  const ringW = (horizontal ? s : 0) + Math.max(leverW, SLOT_THICKNESS);
  const ringH = (horizontal ? 0 : s) + Math.max(leverH, SLOT_THICKNESS);
  const hitCross = 8;
  return (
    <g {...rootProps} transform={transform}>
      {title}
      <rect
        className="focus-ring"
        x={-ringW / 2 - FOCUS_MARGIN}
        y={-ringH / 2 - FOCUS_MARGIN}
        width={ringW + 2 * FOCUS_MARGIN}
        height={ringH + 2 * FOCUS_MARGIN}
        rx={CORNER + FOCUS_MARGIN}
      />
      <rect
        x={-slotW / 2}
        y={-slotH / 2}
        width={slotW}
        height={slotH}
        rx={SLOT_THICKNESS / 2}
        fill="var(--ctl-body)"
      />
      {control.positions.map((p, i) => {
        const o = offsets[i] ?? 0;
        const cx = horizontal ? o : 0;
        const cy = horizontal ? 0 : o;
        return (
          <g key={p.value} onPointerDown={() => select(i)}>
            <rect
              x={cx - (horizontal ? step / 2 : hitCross / 2)}
              y={cy - (horizontal ? hitCross / 2 : step / 2)}
              width={horizontal ? step : hitCross}
              height={horizontal ? hitCross : step}
              fill="transparent"
            />
            {p.label ? (
              <text
                className="ctl-label"
                style={{ fontSize: 2.1 }}
                x={horizontal ? cx : 4.5}
                y={horizontal ? -4.5 : cy}
                textAnchor={horizontal ? 'middle' : 'start'}
              >
                {p.label}
              </text>
            ) : null}
          </g>
        );
      })}
      <rect
        x={(horizontal ? selected : 0) - leverW / 2}
        y={(horizontal ? 0 : selected) - leverH / 2}
        width={leverW}
        height={leverH}
        rx={0.9}
        fill="var(--ctl-cap)"
        stroke="var(--ctl-cap-hi)"
        strokeWidth={0.3}
        pointerEvents="none"
      />
      {control.label ? (
        <text className="ctl-label" x={0} y={(horizontal ? 0 : s / 2) + 5.5}>
          {control.label}
        </text>
      ) : null}
    </g>
  );
}
