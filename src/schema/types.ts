/**
 * Resolved (expanded, validated) control types. These are what the surface and
 * bindings consume; raw file types live in generated.ts.
 */
import type { ResolvedTaper } from '../engine/math/taper';
import type { MixerEngine, MixerSurface, ParamDecl } from './generated';

export type Unit = 'dB' | 'Hz' | '%' | '';
export type Orientation = 'vertical' | 'horizontal';
export type LedColor = 'red' | 'green' | 'amber' | 'blue' | 'white';

interface BaseControl {
  /** Concrete id, e.g. "ch3.eq.lo". */
  readonly id: string;
  /** Short label printed on the panel, e.g. "LOW". */
  readonly label: string;
  /** Human group name, e.g. "Channel 3". */
  readonly section: string;
  /** Centre position in mm from the panel's top-left. */
  readonly x: number;
  readonly y: number;
  readonly tooltip?: string;
  /** Human name for drill prompts, e.g. "Filter select". */
  readonly name?: string;
  /** Position in document (= keyboard Tab) order. */
  readonly order: number;
}

export interface ContinuousControl extends BaseControl {
  readonly type: 'knob' | 'fader' | 'crossfader';
  readonly bind: string;
  readonly range: { readonly min: number; readonly max: number };
  readonly unit: Unit;
  /** Normalized 0..1. */
  readonly default: number;
  readonly taper: ResolvedTaper;
  /** Normalized positions that snap. */
  readonly detents: readonly { readonly at: number; readonly width: number }[];
}

export interface KnobControl extends ContinuousControl {
  readonly type: 'knob';
  readonly sweepDeg: number;
  /** Diameter in mm. */
  readonly size: number;
}

export interface FaderControl extends ContinuousControl {
  readonly type: 'fader' | 'crossfader';
  /** Travel in mm. */
  readonly length: number;
  readonly orientation: Orientation;
}

export interface ButtonControl extends BaseControl {
  readonly type: 'button';
  readonly bind: string;
  readonly mode: 'toggle' | 'momentary';
  readonly exclusiveGroup?: string;
  readonly default: boolean;
  readonly size: number;
  readonly color: LedColor;
}

export interface ChoiceControl extends BaseControl {
  readonly type: 'button-group' | 'switch';
  readonly bind: string;
  readonly positions: readonly { readonly value: string; readonly label: string }[];
  readonly default: string;
  readonly orientation: Orientation;
  /** Button size (button-group) or switch body length (switch) in mm. */
  readonly size: number;
}

export interface MeterControl extends BaseControl {
  readonly type: 'meter';
  readonly bind: string;
  readonly segments: number;
  readonly length: number;
  readonly orientation: Orientation;
}

export interface LabelControl extends BaseControl {
  readonly type: 'label';
  readonly text: string;
  /** Font size in mm. */
  readonly size: number;
}

export type ResolvedControl =
  KnobControl | FaderControl | ButtonControl | ChoiceControl | MeterControl | LabelControl;

export type InteractiveControl = Exclude<ResolvedControl, MeterControl | LabelControl>;

export interface EnginePath extends ParamDecl {
  /** Absolute path, e.g. "ch3.eq.lo". */
  readonly path: string;
  readonly channel?: string;
}

export interface ResolvedMixer {
  readonly surface: MixerSurface;
  readonly engine: MixerEngine;
  readonly controls: readonly ResolvedControl[];
  readonly byId: ReadonlyMap<string, ResolvedControl>;
  readonly paths: ReadonlyMap<string, EnginePath>;
}

export const isInteractive = (c: ResolvedControl): c is InteractiveControl =>
  c.type !== 'meter' && c.type !== 'label';
