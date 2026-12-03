/**
 * Zustand store: every control's value keyed by resolved control id.
 * `norm` is the source of truth; `value` is derived from it via the control's taper.
 */
import { create } from 'zustand';
import { clamp01 } from '../engine/math/taper';
import type { ResolvedControl, ResolvedMixer } from '../schema/types';
import { choiceNorm, defaultNorm, deriveValue, type ControlValue } from './values';

export interface MixerState {
  mixer: ResolvedMixer | null;
  values: Record<string, ControlValue>;
  labelsVisible: boolean;

  init(mixer: ResolvedMixer): void;
  /** Set a continuous/choice/meter position (0..1). Buttons should use setButton. */
  setNorm(id: string, norm: number): void;
  setChoice(id: string, value: string): void;
  /** Set a button. Turning on a button with an exclusiveGroup turns the others off. */
  setButton(id: string, on: boolean): void;
  /** Toggle a toggle-button (pressing a lit one releases it). */
  toggleButton(id: string): void;
  reset(id: string): void;
  resetAll(): void;
  setLabelsVisible(v: boolean): void;
}

const valueOf = (c: ResolvedControl, norm: number): ControlValue => ({
  norm,
  value: deriveValue(c, norm),
});

function defaults(mixer: ResolvedMixer): Record<string, ControlValue> {
  const values: Record<string, ControlValue> = {};
  for (const c of mixer.controls) {
    if (c.type === 'label') continue;
    values[c.id] = valueOf(c, defaultNorm(c));
  }
  return values;
}

export const useMixerStore = create<MixerState>()((set, get) => {
  const control = (id: string): ResolvedControl | undefined => get().mixer?.byId.get(id);

  return {
    mixer: null,
    values: {},
    labelsVisible: true,

    init(mixer) {
      set({ mixer, values: defaults(mixer) });
    },

    setNorm(id, norm) {
      const c = control(id);
      if (!c || c.type === 'label') return;
      if (c.type === 'button') return get().setButton(id, norm >= 0.5);
      const n = clamp01(norm);
      const prev = get().values[id];
      if (prev && prev.norm === n) return;
      set((s) => ({ values: { ...s.values, [id]: valueOf(c, n) } }));
    },

    setChoice(id, value) {
      const c = control(id);
      if (!c || (c.type !== 'button-group' && c.type !== 'switch')) return;
      get().setNorm(id, choiceNorm(c, value));
    },

    setButton(id, on) {
      const c = control(id);
      if (!c || c.type !== 'button') return;
      const mixer = get().mixer!;
      set((s) => {
        const values = { ...s.values, [id]: valueOf(c, on ? 1 : 0) };
        if (on && c.exclusiveGroup) {
          for (const other of mixer.controls) {
            if (
              other.type === 'button' &&
              other.id !== id &&
              other.exclusiveGroup === c.exclusiveGroup
            ) {
              values[other.id] = valueOf(other, 0);
            }
          }
        }
        return { values };
      });
    },

    toggleButton(id) {
      const v = get().values[id];
      get().setButton(id, !(v && v.norm >= 0.5));
    },

    reset(id) {
      const c = control(id);
      if (!c || c.type === 'label') return;
      if (c.type === 'button') return get().setButton(id, c.default);
      get().setNorm(id, defaultNorm(c));
    },

    resetAll() {
      const mixer = get().mixer;
      if (mixer) set({ values: defaults(mixer) });
    },

    setLabelsVisible(v) {
      set({ labelsVisible: v });
    },
  };
});

/** Subscribe a component to one control's value. */
export function useControlValue(id: string): ControlValue {
  return useMixerStore((s) => s.values[id] ?? ZERO);
}
const ZERO: ControlValue = { norm: 0, value: 0 };
