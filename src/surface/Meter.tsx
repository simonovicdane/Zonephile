/**
 * LED bar meter with peak hold. Draws only: the level comes from the store
 * (norm 0..1, written by the audio engine). Not interactive.
 *
 * Geometry is in mm. control.x / control.y is the bar's centre; the bar runs
 * bottom to top when vertical and left to right when horizontal.
 */
import { useEffect, useRef, useState } from 'react';
import type { MeterControl } from '../schema/types';
import { useControlValue, useMixerStore } from '../state/store';

const DEFAULT_HOLD_MS = 1500;
const DEFAULT_RELEASE_MS = 300;
/** Cross-section of one LED segment. */
const SEG_WIDTH = 2.6;
/** Gap between neighbouring segments along the bar. */
const GAP = 0.5;
/** Housing is wider than the LEDs and extends 1 mm past each end. */
const HOUSING_WIDTH = 3.6;
const HOUSING_END = 1;
const HOUSING_RADIUS = 0.6;

export type SegmentColor = 'red' | 'amber' | 'green';

/** Top segment is red, the two below it amber, the rest green. */
export function segmentColor(i: number, segments: number): SegmentColor {
  if (i >= segments - 1) return 'red';
  if (i >= segments - 3) return 'amber';
  return 'green';
}

/** Number of segments lit for a level, counted from the bottom (or left). */
export function litCount(norm: number, segments: number): number {
  const n = Math.min(1, Math.max(0, norm));
  return Math.min(segments, Math.max(0, Math.round(n * segments)));
}

/** A held peak: highest segment index, and the time (ms) it was set. */
export interface PeakHold {
  readonly index: number;
  readonly at: number;
}

/**
 * Segment index the held peak has fallen to at time `now`. It stays for `holdMs`,
 * then drops one segment every `stepMs`. The caller clamps it to the live level.
 */
export function peakIndexAt(hold: PeakHold, now: number, holdMs: number, stepMs: number): number {
  const since = now - hold.at;
  if (since <= holdMs) return hold.index;
  const steps = Math.floor((since - holdMs) / stepMs);
  return Math.max(-1, hold.index - steps);
}

export function Meter({ control }: { control: MeterControl }) {
  const { norm } = useControlValue(control.id);
  const meters = useMixerStore((s) => s.mixer?.engine.meters);
  const holdMs = meters?.holdMs.value ?? DEFAULT_HOLD_MS;
  const releaseMs = meters?.releaseMs.value ?? DEFAULT_RELEASE_MS;

  const segments = Math.max(1, control.segments);
  const lit = litCount(norm, segments);
  const top = lit - 1;

  const holdRef = useRef<PeakHold>({ index: -1, at: 0 });
  const [shownPeak, setShownPeak] = useState(-1);

  // A level at or above the held peak takes the hold and restarts its timer.
  useEffect(() => {
    if (top >= holdRef.current.index) {
      holdRef.current = { index: top, at: performance.now() };
    }
  }, [top]);

  // Redraw each frame only while a held peak sits above the live level.
  useEffect(() => {
    if (holdRef.current.index <= top) return;
    const stepMs = Math.max(1, releaseMs / segments);
    let frame = 0;
    const tick = (now: number): void => {
      const idx = peakIndexAt(holdRef.current, now, holdMs, stepMs);
      setShownPeak(idx);
      if (idx > top) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [top, holdMs, releaseMs, segments]);

  const peak = Math.max(top, shownPeak);
  const vertical = control.orientation === 'vertical';
  const pitch = control.length / segments;
  const cell = pitch - GAP;

  const segBox = (i: number) =>
    vertical
      ? {
          x: control.x - SEG_WIDTH / 2,
          y: control.y + control.length / 2 - (i + 1) * pitch + GAP / 2,
          w: SEG_WIDTH,
          h: cell,
        }
      : {
          x: control.x - control.length / 2 + i * pitch + GAP / 2,
          y: control.y - SEG_WIDTH / 2,
          w: cell,
          h: SEG_WIDTH,
        };

  const housing = vertical
    ? {
        x: control.x - HOUSING_WIDTH / 2,
        y: control.y - (control.length + 2 * HOUSING_END) / 2,
        w: HOUSING_WIDTH,
        h: control.length + 2 * HOUSING_END,
      }
    : {
        x: control.x - (control.length + 2 * HOUSING_END) / 2,
        y: control.y - HOUSING_WIDTH / 2,
        w: control.length + 2 * HOUSING_END,
        h: HOUSING_WIDTH,
      };

  const cells = Array.from({ length: segments }, (_, i) => {
    const isLit = i < lit || i === peak;
    const colour = segmentColor(i, segments);
    const box = segBox(i);
    return (
      <rect
        key={i}
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        style={{ fill: isLit ? `var(--led-${colour})` : 'var(--led-off)' }}
      />
    );
  });

  const labelText = control.label.trim();
  const labelNode =
    labelText === '' ? null : vertical ? (
      <text className="ctl-label" x={control.x} y={control.y + control.length / 2 + 2.6}>
        {control.label}
      </text>
    ) : (
      <text
        className="ctl-label"
        x={control.x - (control.length + 2 * HOUSING_END) / 2 - 1}
        y={control.y}
        style={{ textAnchor: 'end' }}
      >
        {control.label}
      </text>
    );

  const ariaLabel = `${control.section} meter ${control.label}`.trim();

  return (
    <g
      role="meter"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={norm}
      data-control-id={control.id}
    >
      <rect
        x={housing.x}
        y={housing.y}
        width={housing.w}
        height={housing.h}
        rx={HOUSING_RADIUS}
        style={{ fill: 'var(--ctl-body)' }}
      />
      {cells}
      {labelNode}
    </g>
  );
}
