import { describe, expect, it } from 'vitest';
import { crossfaderGains, type CrossfaderLaw } from '../../src/engine/math/crossfader';
import {
  butterworthQs,
  linkwitzRileyAllpassQs,
  linkwitzRileySections,
} from '../../src/engine/math/butterworth';
import { makeTanhCurve } from '../../src/engine/math/softclip';
import { peakAbs, peakToMeterNorm } from '../../src/engine/math/meter';

const db = (g: number): number => 20 * Math.log10(g);

describe('crossfaderGains', () => {
  it('constant power is -3.01 dB on both sides at centre', () => {
    const g = crossfaderGains('constantPower', 0.5);
    expect(db(g.x)).toBeCloseTo(-3.01, 1);
    expect(db(g.y)).toBeCloseTo(-3.01, 1);
    expect(Math.abs(db(g.x) - -3.0103)).toBeLessThan(0.05);
    expect(Math.abs(db(g.y) - -3.0103)).toBeLessThan(0.05);
  });

  it('constant power keeps sum of squares at 1', () => {
    for (const x of [0, 0.1, 0.25, 0.5, 0.73, 0.9, 1]) {
      const g = crossfaderGains('constantPower', x);
      expect(g.x * g.x + g.y * g.y).toBeCloseTo(1, 12);
    }
  });

  it('linear is -6.02 dB on both sides at centre', () => {
    const g = crossfaderGains('linear', 0.5);
    expect(g.x).toBe(0.5);
    expect(g.y).toBe(0.5);
    expect(Math.abs(db(g.x) - -6.0206)).toBeLessThan(0.05);
    expect(Math.abs(db(g.y) - -6.0206)).toBeLessThan(0.05);
  });

  it('fastCut is unity on the opposite side once past the cut point', () => {
    expect(crossfaderGains('fastCut', 0.03).y).toBe(1);
    expect(crossfaderGains('fastCut', 0.5).y).toBe(1);
    expect(crossfaderGains('fastCut', 1).y).toBe(1);
    expect(crossfaderGains('fastCut', 0.97).x).toBe(1);
    expect(crossfaderGains('fastCut', 0.5).x).toBe(1);
    expect(crossfaderGains('fastCut', 0).x).toBe(1);
  });

  it('fastCut is zero on the far side', () => {
    expect(crossfaderGains('fastCut', 0).y).toBe(0);
    expect(crossfaderGains('fastCut', 1).x).toBe(0);
  });

  it('fastCut honours a custom cut point', () => {
    expect(crossfaderGains('fastCut', 0.1, 0.2).y).toBeCloseTo(0.5, 12);
    expect(crossfaderGains('fastCut', 0.2, 0.2).y).toBe(1);
  });

  it('endpoints are exact for every law', () => {
    const laws: CrossfaderLaw[] = ['constantPower', 'linear', 'fastCut'];
    for (const law of laws) {
      expect(crossfaderGains(law, 0)).toEqual({ x: 1, y: 0 });
      expect(crossfaderGains(law, 1)).toEqual({ x: 0, y: 1 });
    }
  });

  it('clamps the position to 0..1', () => {
    expect(crossfaderGains('linear', -2)).toEqual({ x: 1, y: 0 });
    expect(crossfaderGains('linear', 5)).toEqual({ x: 0, y: 1 });
  });

  it('keeps every gain within 0..1', () => {
    const laws: CrossfaderLaw[] = ['constantPower', 'linear', 'fastCut'];
    for (const law of laws) {
      for (let i = 0; i <= 100; i++) {
        const g = crossfaderGains(law, i / 100);
        expect(g.x).toBeGreaterThanOrEqual(0);
        expect(g.x).toBeLessThanOrEqual(1);
        expect(g.y).toBeGreaterThanOrEqual(0);
        expect(g.y).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('butterworthQs', () => {
  it('order 2 gives 1/sqrt(2)', () => {
    const qs = butterworthQs(2);
    expect(qs).toHaveLength(1);
    expect(qs[0]).toBeCloseTo(0.7071, 4);
  });

  it('order 4 gives 0.5412 and 1.3066 ascending', () => {
    const qs = butterworthQs(4);
    expect(qs).toHaveLength(2);
    expect(qs[0]).toBeCloseTo(0.5412, 4);
    expect(qs[1]).toBeCloseTo(1.3066, 4);
  });

  it('order 8 has four ascending sections', () => {
    const qs = butterworthQs(8);
    expect(qs).toHaveLength(4);
    for (let i = 1; i < qs.length; i++) expect(qs[i]!).toBeGreaterThan(qs[i - 1]!);
  });

  it('throws on odd or too-small orders', () => {
    expect(() => butterworthQs(3)).toThrow();
    expect(() => butterworthQs(5)).toThrow();
    expect(() => butterworthQs(0)).toThrow();
    expect(() => butterworthQs(-2)).toThrow();
  });
});

describe('linkwitzRileySections', () => {
  it('LR4 is two cascaded order-2 Butterworth sections', () => {
    const qs = linkwitzRileySections(4);
    expect(qs).toHaveLength(2);
    expect(qs[0]).toBeCloseTo(0.7071, 4);
    expect(qs[1]).toBeCloseTo(0.7071, 4);
  });

  it('LR8 is the order-4 Butterworth pair repeated twice', () => {
    const qs = linkwitzRileySections(8);
    const expected = [0.5412, 1.3066, 0.5412, 1.3066];
    expect(qs).toHaveLength(4);
    qs.forEach((q, i) => expect(q).toBeCloseTo(expected[i]!, 4));
  });

  it('throws on unsupported orders', () => {
    expect(() => linkwitzRileySections(2)).toThrow();
    expect(() => linkwitzRileySections(6)).toThrow();
    expect(() => linkwitzRileySections(12)).toThrow();
  });
});

describe('linkwitzRileyAllpassQs', () => {
  it('LR4 allpass is one section at 1/sqrt(2)', () => {
    const qs = linkwitzRileyAllpassQs(4);
    expect(qs).toHaveLength(1);
    expect(qs[0]).toBeCloseTo(0.7071, 4);
  });

  it('LR8 allpass is the order-4 Butterworth pair', () => {
    const qs = linkwitzRileyAllpassQs(8);
    expect(qs).toHaveLength(2);
    expect(qs[0]).toBeCloseTo(0.5412, 4);
    expect(qs[1]).toBeCloseTo(1.3066, 4);
  });

  it('throws on unsupported orders', () => {
    expect(() => linkwitzRileyAllpassQs(2)).toThrow();
    expect(() => linkwitzRileyAllpassQs(6)).toThrow();
  });
});

describe('makeTanhCurve', () => {
  it('returns a Float32Array of the requested length', () => {
    const c = makeTanhCurve(9, 2);
    expect(c).toBeInstanceOf(Float32Array);
    expect(c).toHaveLength(9);
  });

  it('throws on even or too-small sizes', () => {
    expect(() => makeTanhCurve(8, 1)).toThrow();
    expect(() => makeTanhCurve(4, 1)).toThrow();
    expect(() => makeTanhCurve(1, 1)).toThrow();
  });

  it('is exactly zero at the centre', () => {
    expect(makeTanhCurve(9, 2)[4]).toBe(0);
    expect(makeTanhCurve(4097, 3)[2048]).toBe(0);
  });

  it('ends are plus and minus tanh(headroom)', () => {
    const headroom = 2;
    const c = makeTanhCurve(101, headroom);
    expect(c[0]).toBeCloseTo(-Math.tanh(headroom), 6);
    expect(c[100]).toBeCloseTo(Math.tanh(headroom), 6);
  });

  it('is monotonically increasing', () => {
    const c = makeTanhCurve(1025, 1.5);
    for (let i = 1; i < c.length; i++) expect(c[i]!).toBeGreaterThan(c[i - 1]!);
  });

  it('is symmetric around the centre', () => {
    const c = makeTanhCurve(101, 2);
    for (let i = 0; i < c.length; i++) {
      expect(c[i]!).toBeCloseTo(-c[c.length - 1 - i]!, 6);
    }
  });
});

describe('peakAbs', () => {
  it('returns the largest absolute sample, including negative peaks', () => {
    expect(peakAbs(new Float32Array([0.1, -0.7, 0.3, 0.2]))).toBeCloseTo(0.7, 6);
    expect(peakAbs(new Float32Array([-0.9, 0.5]))).toBeCloseTo(0.9, 6);
  });

  it('returns 0 for an empty buffer', () => {
    expect(peakAbs(new Float32Array(0))).toBe(0);
  });
});

describe('peakToMeterNorm', () => {
  const range: readonly [number, number] = [-18, 18];

  it('maps 0 dBFS to 1 when zero is -18 dBFS', () => {
    expect(peakToMeterNorm(1, -18, range)).toBeCloseTo(1, 12);
  });

  it('maps -18 dBFS to the midpoint when zero is -18 dBFS', () => {
    expect(peakToMeterNorm(10 ** (-18 / 20), -18, range)).toBeCloseTo(0.5, 12);
  });

  it('clamps below the range to 0', () => {
    expect(peakToMeterNorm(10 ** (-60 / 20), -18, range)).toBe(0);
  });

  it('clamps above the range to 1', () => {
    expect(peakToMeterNorm(4, -18, range)).toBe(1);
  });

  it('returns 0 for silence and non-positive peaks', () => {
    expect(peakToMeterNorm(0, -18, range)).toBe(0);
    expect(peakToMeterNorm(-0.5, -18, range)).toBe(0);
  });
});
