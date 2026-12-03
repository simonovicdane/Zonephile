/**
 * Printed text on the panel. Not interactive.
 */
import type { LabelControl } from '../schema/types';

export function Label({ control }: { control: LabelControl }) {
  return (
    <g data-control-id={control.id}>
      <text className="ctl-label" x={control.x} y={control.y} style={{ fontSize: control.size }}>
        {control.text}
      </text>
    </g>
  );
}
