import { describe, expect, it } from 'vitest';
import { dbToGain, tableDb, taperValue, type TablePoint } from '../../src/engine/math/taper';

const fader: TablePoint[] = [
  [0, null],
  [0.1, -60],
  [0.5, -20],
  [0.75, -8],
  [1, 0],
];

describe('tableDb', () => {
  it('hits every table point', () => {
    for (const [x, v] of fader) expect(tableDb(fader, x)).toBe(v ?? -Infinity);
  });

  it('interpolates linearly in dB between finite points', () => {
    expect(tableDb(fader, 0.3)).toBeCloseTo(-40, 10);
    expect(tableDb(fader, 0.875)).toBeCloseTo(-4, 10);
  });

  it('fades in linear gain from -inf so there is no jump', () => {
    const g = dbToGain(tableDb(fader, 0.05));
    expect(g).toBeCloseTo(dbToGain(-60) / 2, 10);
    expect(tableDb(fader, 0.0001)).toBeLessThan(-100);
  });

  it('clamps outside 0..1', () => {
    expect(tableDb(fader, -1)).toBe(-Infinity);
    expect(tableDb(fader, 2)).toBe(0);
  });
});

describe('taperValue', () => {
  it('linear maps across the range', () => {
    expect(taperValue({ type: 'linear' }, { min: -10, max: 10 }, 0.5)).toBe(0);
    expect(taperValue({ type: 'linear' }, { min: -10, max: 10 }, 1)).toBe(10);
  });

  it('exp gives fc = 20 * 1000^x for a 20 Hz..20 kHz knob', () => {
    for (const x of [0, 0.25, 0.5, 1]) {
      expect(taperValue({ type: 'exp' }, { min: 20, max: 20000 }, x)).toBeCloseTo(
        20 * Math.pow(1000, x),
        6,
      );
    }
  });
});

describe('isolator knob taper from engine.json', () => {
  it('bottom = kill (gain 0), centre = unity, top = +6 dB (gain ≈ 2.0)', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const engine = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../../mixers/xone43-style/engine.json'), 'utf8'),
    ) as { isolator: { knobTaper: { value: TablePoint[] } } };
    const pts = engine.isolator.knobTaper.value;
    expect(dbToGain(tableDb(pts, 0))).toBeCloseTo(0, 2);
    expect(dbToGain(tableDb(pts, 0.5))).toBeCloseTo(1, 2);
    expect(Math.abs(dbToGain(tableDb(pts, 1)) - 2)).toBeLessThanOrEqual(0.01);
  });
});
