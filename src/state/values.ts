/**
 * Pure helpers: normalized position ↔ engineering value ↔ display text.
 * The store keeps `norm` (0..1) as the single source of truth and derives the rest here.
 */
import { clamp01, taperValue } from '../engine/math/taper';
import type { ChoiceControl, ContinuousControl, ResolvedControl } from '../schema/types';

export type EngValue = number | string | boolean;

export interface ControlValue {
  /** Normalized position 0..1. Buttons are 0/1; choices are index/(n-1). */
  readonly norm: number;
  /** Engineering value: dB/Hz/% number, choice value string, or button boolean. */
  readonly value: EngValue;
}

export function choiceIndex(c: ChoiceControl, norm: number): number {
  const n = c.positions.length;
  return Math.round(clamp01(norm) * (n - 1));
}

export function choiceNorm(c: ChoiceControl, value: string): number {
  const i = c.positions.findIndex((p) => p.value === value);
  return c.positions.length > 1 ? Math.max(0, i) / (c.positions.length - 1) : 0;
}

/** Snap a continuous control's position into any detent zone it falls in. */
export function snapDetent(c: ContinuousControl, norm: number): number {
  const n = clamp01(norm);
  for (const d of c.detents) if (Math.abs(n - d.at) <= d.width) return d.at;
  return n;
}

export function deriveValue(c: ResolvedControl, norm: number): EngValue {
  switch (c.type) {
    case 'knob':
    case 'fader':
    case 'crossfader':
      return taperValue(c.taper, c.range, norm);
    case 'button':
      return norm >= 0.5;
    case 'button-group':
    case 'switch':
      return c.positions[choiceIndex(c, norm)]!.value;
    case 'meter':
    case 'label':
      return clamp01(norm);
  }
}

export function defaultNorm(c: ResolvedControl): number {
  switch (c.type) {
    case 'knob':
    case 'fader':
    case 'crossfader':
      return c.default;
    case 'button':
      return c.default ? 1 : 0;
    case 'button-group':
    case 'switch':
      return choiceNorm(c, c.default);
    default:
      return 0;
  }
}

function formatNumber(v: number, unit: string): string {
  if (unit === 'dB') {
    if (v === -Infinity || v < -99) return '−∞ dB';
    const r = Math.round(v * 10) / 10;
    const s = r === 0 ? '0' : r > 0 ? `+${r.toFixed(1)}` : `−${Math.abs(r).toFixed(1)}`;
    return `${s.replace(/\.0$/, '')} dB`;
  }
  if (unit === 'Hz') {
    if (v >= 1000) return `${(Math.round(v / 100) / 10).toString()} kHz`;
    return `${Math.round(v)} Hz`;
  }
  if (unit === '%') return `${Math.round(v)}%`;
  return `${Math.round(v * 100) / 100}`;
}

/** Human-readable value for aria-valuetext and tooltips, e.g. "−12 dB", "1.2 kHz", "OFF". */
export function formatValue(c: ResolvedControl, norm: number): string {
  switch (c.type) {
    case 'knob':
    case 'fader':
    case 'crossfader':
      return formatNumber(taperValue(c.taper, c.range, norm), c.unit);
    case 'button':
      return norm >= 0.5 ? 'on' : 'off';
    case 'button-group':
    case 'switch':
      return c.positions[choiceIndex(c, norm)]!.label;
    default:
      return '';
  }
}

/** Accessible name, e.g. "Channel 3 HI". */
export function accessibleName(c: ResolvedControl): string {
  return [c.section, c.label].filter(Boolean).join(' ');
}
