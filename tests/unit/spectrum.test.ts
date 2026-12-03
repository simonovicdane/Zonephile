import { describe, expect, it } from 'vitest';
import {
  bandStats,
  fftInPlace,
  hann,
  toneLevelDb,
  transferMagnitudeDb,
} from '../../src/engine/math/spectrum';

/** Seeded LCG returning values in [-0.5, 0.5). */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296 - 0.5;
  };
}

function noise(n: number, seed: number): Float32Array {
  const next = lcg(seed);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = next();
  return out;
}

const SR = 48000;

describe('fftInPlace', () => {
  it('turns a length-16 impulse into all ones', () => {
    const re = new Float64Array(16);
    const im = new Float64Array(16);
    re[0] = 1;
    fftInPlace(re, im);
    for (let k = 0; k < 16; k++) {
      expect(re[k]).toBeCloseTo(1, 12);
      expect(im[k]).toBeCloseTo(0, 12);
    }
  });

  it('puts a bin-4 sine at bins 4 and 60 with magnitude 32', () => {
    const n = 64;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.sin((2 * Math.PI * 4 * i) / n);
    fftInPlace(re, im);
    for (let k = 0; k < n; k++) {
      const mag = Math.hypot(re[k]!, im[k]!);
      expect(mag).toBeCloseTo(k === 4 || k === 60 ? 32 : 0, 9);
    }
  });

  it('satisfies Parseval on random data', () => {
    const n = 256;
    const next = lcg(12345);
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    let timeEnergy = 0;
    for (let i = 0; i < n; i++) {
      re[i] = next();
      im[i] = next();
      timeEnergy += re[i]! ** 2 + im[i]! ** 2;
    }
    fftInPlace(re, im);
    let freqEnergy = 0;
    for (let k = 0; k < n; k++) freqEnergy += re[k]! ** 2 + im[k]! ** 2;
    expect(freqEnergy / n).toBeCloseTo(timeEnergy, 9);
  });

  it('throws on non-power-of-two lengths', () => {
    expect(() => fftInPlace(new Float64Array(12), new Float64Array(12))).toThrow();
    expect(() => fftInPlace(new Float64Array(0), new Float64Array(0))).toThrow();
  });
});

describe('hann', () => {
  it('is periodic: starts at 0, peaks at n/2, sums to n/2', () => {
    const w = hann(64);
    expect(w[0]).toBe(0);
    expect(w[32]).toBeCloseTo(1, 12);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(32, 12);
  });
});

describe('transferMagnitudeDb', () => {
  const x = noise(1 << 17, 2024);

  it('reports 0 dB for y = x', () => {
    const { freqs, db } = transferMagnitudeDb(x, x, SR);
    expect(freqs.length).toBe(4097);
    expect(freqs[1]).toBeCloseTo(SR / 8192, 12);
    const { min, max } = bandStats(freqs, db, 50, 15000);
    expect(min).toBeGreaterThan(-0.01);
    expect(max).toBeLessThan(0.01);
  });

  it('reports -6.02 dB for y = 0.5 x', () => {
    const y = x.map((v) => 0.5 * v);
    const { freqs, db } = transferMagnitudeDb(x, y, SR);
    const { min, max } = bandStats(freqs, db, 50, 15000);
    expect(min).toBeGreaterThan(-6.0206 - 0.01);
    expect(max).toBeLessThan(-6.0206 + 0.01);
  });

  it('ignores pure delay (magnitude only)', () => {
    const y = new Float32Array(x.length);
    for (let i = 3; i < x.length; i++) y[i] = x[i - 3]!;
    const { freqs, db } = transferMagnitudeDb(x, y, SR);
    const { min, max } = bandStats(freqs, db, 50, 15000);
    expect(min).toBeGreaterThan(-0.1);
    expect(max).toBeLessThan(0.1);
  });

  it('matches the analytic response of a one-pole low-pass', () => {
    const a = 0.1;
    const y = new Float32Array(x.length);
    let state = 0;
    for (let i = 0; i < x.length; i++) {
      state = a * x[i]! + (1 - a) * state;
      y[i] = state;
    }
    const { freqs, db } = transferMagnitudeDb(x, y, SR);
    const k = Math.round((100 * 8192) / SR);
    const w = (2 * Math.PI * freqs[k]!) / SR;
    const denomRe = 1 - (1 - a) * Math.cos(w);
    const denomIm = (1 - a) * Math.sin(w);
    const expected = 20 * Math.log10(a / Math.hypot(denomRe, denomIm));
    expect(Math.abs(db[k]! - expected)).toBeLessThan(0.2);
  });

  it('returns NaN where the input has no power', () => {
    const n = 1 << 14;
    const tone = new Float32Array(n);
    for (let i = 0; i < n; i++) tone[i] = Math.sin((2 * Math.PI * 1024 * i) / 8192);
    const { db } = transferMagnitudeDb(tone, tone, SR);
    expect(db.some((v) => Number.isNaN(v))).toBe(true);
    expect(db[1024]).toBeCloseTo(0, 6);
  });

  it('throws with fewer samples than nfft or bad arguments', () => {
    const short = new Float32Array(4096);
    expect(() => transferMagnitudeDb(short, short, SR)).toThrow();
    expect(() => transferMagnitudeDb(x, x, SR, 1000)).toThrow();
    expect(() => transferMagnitudeDb(x, x.subarray(1), SR)).toThrow();
  });
});

describe('toneLevelDb', () => {
  it('reads -15.05 dBFS for a 0.25-amplitude 1 kHz sine', () => {
    const n = SR;
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++) y[i] = 0.25 * Math.sin((2 * Math.PI * 1000 * i) / SR);
    expect(Math.abs(toneLevelDb(y, SR, 1000) - -15.05)).toBeLessThan(0.05);
  });

  it('ignores the skipped start of the signal', () => {
    const y = new Float32Array(SR);
    y.fill(1, 0, 4000);
    y.fill(0.1, 4800);
    expect(toneLevelDb(y, SR, 0)).toBeCloseTo(-20, 6);
  });
});

describe('bandStats', () => {
  it('respects bounds and ignores NaN', () => {
    const freqs = Float64Array.from([0, 100, 200, 300, 400]);
    const db = Float64Array.from([-50, NaN, -3, 5, 9]);
    expect(bandStats(freqs, db, 100, 300)).toEqual({ min: -3, max: 5 });
    expect(bandStats(freqs, db, 0, 400)).toEqual({ min: -50, max: 9 });
  });

  it('returns NaN when no bin qualifies', () => {
    const r = bandStats(Float64Array.from([0, 1]), Float64Array.from([NaN, 2]), 5, 6);
    expect(r.min).toBeNaN();
    expect(r.max).toBeNaN();
  });
});
