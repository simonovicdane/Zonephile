import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadMixer } from '../../src/schema/loader';
import { useMixerStore } from '../../src/state/store';
import { formatValue, snapDetent } from '../../src/state/values';

const root = resolve(import.meta.dirname, '../..');
const read = (p: string): unknown => JSON.parse(readFileSync(join(root, p), 'utf8'));
const mixer = loadMixer(
  read('mixers/xone43-style/surface.json'),
  read('mixers/xone43-style/engine.json'),
);
const s = () => useMixerStore.getState();

beforeEach(() => s().init(mixer));

describe('store', () => {
  it('initialises every non-label control from its default', () => {
    const ids = mixer.controls.filter((c) => c.type !== 'label').map((c) => c.id);
    expect(Object.keys(s().values).sort()).toEqual(ids.sort());
    expect(s().values['ch1.eq.lo']).toEqual({ norm: 0.5, value: 0 });
    expect(s().values['vcf.mode']!.value).toBe('lpf');
    expect(s().values['ch2.xfAssign']!.value).toBe('off');
  });

  it('stores normalized position plus the derived engineering value', () => {
    s().setNorm('ch1.trim', 1);
    expect(s().values['ch1.trim']).toEqual({ norm: 1, value: 10 });
    s().setNorm('ch1.eq.hi', 0);
    expect(s().values['ch1.eq.hi']!.value).toBe(-Infinity);
  });

  it('clamps out-of-range positions', () => {
    s().setNorm('ch1.fader', 3);
    expect(s().values['ch1.fader']!.norm).toBe(1);
  });

  it('filter-select buttons are mutually exclusive; pressing a lit one releases it', () => {
    s().toggleButton('ch1.vcfSelect');
    s().toggleButton('ch3.vcfSelect');
    const lit = () => [1, 2, 3, 4].filter((n) => s().values[`ch${n}.vcfSelect`]!.value === true);
    expect(lit()).toEqual([3]);
    s().toggleButton('ch3.vcfSelect');
    expect(lit()).toEqual([]);
  });

  it('cue buttons are independent', () => {
    s().toggleButton('ch1.cue');
    s().toggleButton('ch2.cue');
    expect(s().values['ch1.cue']!.value).toBe(true);
    expect(s().values['ch2.cue']!.value).toBe(true);
  });

  it('choices map value ↔ norm', () => {
    s().setChoice('ch1.xfAssign', 'y');
    expect(s().values['ch1.xfAssign']).toEqual({ norm: 1, value: 'y' });
    s().setChoice('xf.curve', 'dipped');
    expect(s().values['xf.curve']!.norm).toBe(0);
  });

  it('reset returns to default', () => {
    s().setNorm('ch1.trim', 0.9);
    s().reset('ch1.trim');
    expect(s().values['ch1.trim']!.norm).toBe(0.5);
  });

  it('labels toggle', () => {
    s().setLabelsVisible(false);
    expect(s().labelsVisible).toBe(false);
  });
});

describe('values', () => {
  const trim = mixer.byId.get('ch1.trim')!;
  const cutoff = mixer.byId.get('vcf.cutoff')!;
  const eq = mixer.byId.get('ch1.eq.mid')!;

  it('formats real units for aria-valuetext', () => {
    expect(formatValue(trim, 0)).toBe('−10 dB');
    expect(formatValue(trim, 0.5)).toBe('0 dB');
    expect(formatValue(trim, 0.6)).toBe('+2 dB');
    expect(formatValue(cutoff, 0)).toBe('20 Hz');
    expect(formatValue(cutoff, 1)).toBe('20 kHz');
    expect(formatValue(eq, 0)).toBe('−∞ dB');
    expect(formatValue(mixer.byId.get('ch1.xfAssign')!, 0.5)).toBe('OFF');
  });

  it('snaps into a detent zone and leaves positions outside it alone', () => {
    if (eq.type !== 'knob') throw new Error('expected knob');
    expect(snapDetent(eq, 0.52)).toBe(0.5);
    expect(snapDetent(eq, 0.6)).toBe(0.6);
  });
});
