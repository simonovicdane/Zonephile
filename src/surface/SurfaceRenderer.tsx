/**
 * Draws a resolved mixer as one SVG in millimetres. Generic: everything comes
 * from the ResolvedControl list. DOM order = document order = keyboard Tab order.
 */
import type { ResolvedControl, ResolvedMixer } from '../schema/types';
import { useMixerStore } from '../state/store';
import { Button } from './Button';
import { Choice } from './Choice';
import { Fader } from './Fader';
import { Knob } from './Knob';
import { Label } from './Label';
import { Meter } from './Meter';

function ControlView({ control }: { control: ResolvedControl }) {
  switch (control.type) {
    case 'knob':
      return <Knob control={control} />;
    case 'fader':
    case 'crossfader':
      return <Fader control={control} />;
    case 'button':
      return <Button control={control} />;
    case 'button-group':
    case 'switch':
      return <Choice control={control} />;
    case 'meter':
      return <Meter control={control} />;
    case 'label':
      return <Label control={control} />;
  }
}

export function SurfaceRenderer({ mixer }: { mixer: ResolvedMixer }) {
  const labelsVisible = useMixerStore((s) => s.labelsVisible);
  const { width: W, height: H, provisional } = mixer.surface.panel;

  return (
    <div className="surface-wrap">
      <svg
        className={`surface${labelsVisible ? '' : ' labels-hidden'}`}
        viewBox={`-4 -4 ${W + 8} ${H + 8}`}
        role="group"
        aria-label={`${mixer.surface.meta.name} control surface`}
        data-mixer-id={mixer.surface.id}
        data-provisional={provisional || undefined}
      >
        <rect
          className="panel-face"
          x={0}
          y={0}
          width={W}
          height={H}
          rx={4}
          fill="var(--panel-face)"
          stroke="var(--panel-edge)"
          strokeWidth={0.8}
        />
        {mixer.controls.map((c) => (
          <ControlView key={c.id} control={c} />
        ))}
      </svg>
    </div>
  );
}
