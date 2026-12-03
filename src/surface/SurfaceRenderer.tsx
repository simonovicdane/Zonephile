/**
 * Draws a resolved mixer as one SVG in millimetres. Generic: everything comes
 * from the ResolvedControl list. DOM order = document order = keyboard Tab order.
 */
import type { KeyboardEvent, MouseEvent, PointerEvent, WheelEvent } from 'react';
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

/** Visual feedback a drill can put on a control. */
export type DrillMark = 'correct' | 'wrong' | 'pulse';

export interface DrillHooks {
  /** Called with the control id the user clicked (or pressed Enter/Space on). */
  onPick(id: string): void;
  marks: Readonly<Record<string, DrillMark>>;
}

const pickedId = (target: EventTarget | null): string | null => {
  const el = target instanceof Element ? target.closest('[data-control-id]') : null;
  return el?.getAttribute('data-control-id') ?? null;
};

export function SurfaceRenderer({ mixer, drill }: { mixer: ResolvedMixer; drill?: DrillHooks }) {
  const labelsVisible = useMixerStore((s) => s.labelsVisible);
  const { width: W, height: H, provisional } = mixer.surface.panel;

  // In drill mode the surface is a picker: capture-phase handlers stop events
  // before they reach the controls, so no value changes.
  const drillHandlers = drill
    ? {
        onPointerDownCapture: (e: PointerEvent) => {
          e.preventDefault();
          e.stopPropagation();
          const id = pickedId(e.target);
          if (id) drill.onPick(id);
        },
        onKeyDownCapture: (e: KeyboardEvent) => {
          if (e.key === 'Tab') return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key !== 'Enter' && e.key !== ' ') return;
          if (e.repeat) return;
          const id = pickedId(e.target);
          if (id) drill.onPick(id);
        },
        onWheelCapture: (e: WheelEvent) => e.stopPropagation(),
        onDoubleClickCapture: (e: MouseEvent) => e.stopPropagation(),
      }
    : {};

  return (
    <div className="surface-wrap">
      <svg
        className={`surface${labelsVisible ? '' : ' labels-hidden'}`}
        viewBox={`-4 -4 ${W + 8} ${H + 8}`}
        role="group"
        aria-label={`${mixer.surface.meta.name} control surface`}
        data-mixer-id={mixer.surface.id}
        data-provisional={provisional || undefined}
        data-drill={drill ? 'on' : undefined}
        {...drillHandlers}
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
        {mixer.controls.map((c) =>
          drill ? (
            <g key={c.id} data-drill-mark={drill.marks[c.id]}>
              <ControlView control={c} />
            </g>
          ) : (
            <ControlView key={c.id} control={c} />
          ),
        )}
      </svg>
    </div>
  );
}
