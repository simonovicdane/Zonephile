import { describe, expect, it } from 'vitest';
import {
  cutoffFromKnob,
  newSvfCoeffs,
  newSvfOut,
  newSvfState,
  qFromResonance,
  setSvfCoeffs,
  svfTick,
  SVF_MODES,
} from '../../src/engine/math/svf';

const FS = 48000;

/** Deterministic noise in -1..1 (mulberry32). */
function seededNoise(n: number, seed: number, amp = 1): Float32Array {
  const out = new Float32Array(n);
  let a = seed >>> 0;
  for (let i = 0; i < n; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    out[i] = amp * ((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1);
  }
  return out;
}

/** Independent straight-line reference of the same equations. */
function referenceSvf(x: Float32Array, fc: number, fs: number, q: number) {
  const g = Math.tan((Math.PI * fc) / fs);
  const k = 1 / q;
  const a1 = 1 / (1 + g * (g + k));
  const a2 = g * a1;
  const a3 = g * a2;
  let ic1eq = 0;
  let ic2eq = 0;
  const lp = new Float64Array(x.length);
  const bp = new Float64Array(x.length);
  const hp = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const xi = x[i]!;
    const v3 = xi - ic2eq;
    const v1 = a1 * ic1eq + a2 * v3;
    const v2 = ic2eq + a2 * ic1eq + a3 * v3;
    ic1eq = 2 * v1 - ic1eq;
    ic2eq = 2 * v2 - ic2eq;
    lp[i] = v2;
    bp[i] = v1;
    hp[i] = xi - k * v1 - v2;
  }
  return { lp, bp, hp };
}

function impulseResponse(fc: number, q: number, n: number): { lp: Float64Array; hp: Float64Array } {
  const c = newSvfCoeffs();
  const s = newSvfState();
  const o = newSvfOut();
  setSvfCoeffs(c, fc, FS, q);
  const lp = new Float64Array(n);
  const hp = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    svfTick(s, c, i === 0 ? 1 : 0, false, o);
    lp[i] = o.lp;
    hp[i] = o.hp;
  }
  return { lp, hp };
}

/** |H(f)| via direct DFT of the impulse response at one frequency. */
function magAt(h: Float64Array, f: number): number {
  const w = (2 * Math.PI * f) / FS;
  let re = 0;
  let im = 0;
  for (let i = 0; i < h.length; i++) {
    re += h[i]! * Math.cos(w * i);
    im -= h[i]! * Math.sin(w * i);
  }
  return Math.hypot(re, im);
}

describe('svfTick vs reference', () => {
  const pairs: [number, number][] = [
    [100, 0.7071],
    [1000, 2],
    [5000, 8],
    [12000, 0.3],
  ];
  for (const [fc, q] of pairs) {
    it(`matches at fc=${fc} Q=${q}`, () => {
      const x = seededNoise(4096, 1234);
      const ref = referenceSvf(x, fc, FS, q);
      const c = newSvfCoeffs();
      const s = newSvfState();
      const o = newSvfOut();
      setSvfCoeffs(c, fc, FS, q);
      for (let i = 0; i < x.length; i++) {
        svfTick(s, c, x[i]!, false, o);
        expect(Math.abs(o.lp - ref.lp[i]!)).toBeLessThan(1e-9);
        expect(Math.abs(o.bp - ref.bp[i]!)).toBeLessThan(1e-9);
        expect(Math.abs(o.hp - ref.hp[i]!)).toBeLessThan(1e-9);
      }
    });
  }
});

describe('impulse response', () => {
  it('LP sums to unity DC gain and HP sums to zero', () => {
    const { lp, hp } = impulseResponse(1000, 0.7071, 48000);
    let sl = 0;
    let sh = 0;
    for (let i = 0; i < lp.length; i++) {
      sl += lp[i]!;
      sh += hp[i]!;
    }
    expect(Math.abs(sl - 1)).toBeLessThan(1e-3);
    expect(Math.abs(sh)).toBeLessThan(1e-3);
  });
});

describe('-3 dB point', () => {
  const target = Math.pow(10, -3.01 / 20);
  for (const fc of [200, 1000, 5000]) {
    it(`LP crosses -3 dB near ${fc} Hz`, () => {
      const { lp } = impulseResponse(fc, 0.7071, 16384);
      let lo = fc / 2;
      let hi = fc * 2;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (magAt(lp, mid) > target) lo = mid;
        else hi = mid;
      }
      const f3 = (lo + hi) / 2;
      expect(Math.abs(f3 - fc) / fc).toBeLessThan(0.05);
    });
  }
});

describe('stability', () => {
  function sweep(saturate: boolean): number {
    const n = 10 * FS;
    const x = seededNoise(n, 99);
    const c = newSvfCoeffs();
    const s = newSvfState();
    const o = newSvfOut();
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const p = i < n / 2 ? i / (n / 2) : 2 - i / (n / 2);
      setSvfCoeffs(c, 20 * Math.pow(1000, p), FS, 12);
      svfTick(s, c, x[i]!, saturate, o);
      const m = Math.max(Math.abs(o.lp), Math.abs(o.bp), Math.abs(o.hp));
      if (!Number.isFinite(m)) return Infinity;
      if (m > peak) peak = m;
    }
    return peak;
  }

  it('stays finite and bounded with saturation at Q=12', () => {
    expect(sweep(true)).toBeLessThan(100);
  });

  it('stays finite without saturation at Q=12', () => {
    expect(Number.isFinite(sweep(false))).toBe(true);
  });
});

describe('mappings', () => {
  it('cutoffFromKnob', () => {
    expect(cutoffFromKnob(0)).toBeCloseTo(20, 9);
    expect(cutoffFromKnob(0.5)).toBeCloseTo(632.456, 2);
    expect(cutoffFromKnob(1)).toBeCloseTo(20000, 6);
    expect(cutoffFromKnob(-1)).toBeCloseTo(20, 9);
    expect(cutoffFromKnob(2)).toBeCloseTo(20000, 6);
  });

  it('qFromResonance endpoints', () => {
    expect(qFromResonance(0, 0.7, 12)).toBeCloseTo(0.7, 9);
    expect(qFromResonance(1, 0.7, 12)).toBeCloseTo(12, 9);
    expect(qFromResonance(-1, 0.7, 12)).toBeCloseTo(0.7, 9);
    expect(qFromResonance(5, 0.7, 12)).toBeCloseTo(12, 9);
  });

  it('mode list order', () => {
    expect(SVF_MODES).toEqual(['hpf', 'bpf', 'lpf']);
  });
});
