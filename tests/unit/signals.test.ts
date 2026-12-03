import { describe, expect, it } from 'vitest';
import {
  click,
  generate,
  logSweep,
  pinkNoise,
  sine,
  TEST_SIGNALS,
} from '../../src/sources/signals';

const SR = 48000;

function zeroCrossings(x: Float32Array, from = 0, to = x.length): number {
  let n = 0;
  for (let i = from + 1; i < to; i++) {
    if ((x[i - 1] ?? 0) < 0 !== (x[i] ?? 0) < 0) n++;
  }
  return n;
}

function peak(x: Float32Array): number {
  let p = 0;
  for (const v of x) p = Math.max(p, Math.abs(v));
  return p;
}

/** Mean power per bin in [lo, hi) Hz via a direct DFT over a short frame set. */
function bandPowerPerBin(x: Float32Array, lo: number, hi: number): number {
  const N = 4096;
  const frames = 8;
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const k0 = Math.ceil((lo * N) / SR);
  const k1 = Math.floor((hi * N) / SR);
  let sum = 0;
  let bins = 0;
  for (let f = 0; f < frames; f++) {
    const off = f * N;
    for (let k = k0; k <= k1; k++) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < N; i++) {
        const v = (x[off + i] ?? 0) * (win[i] ?? 0);
        const a = (2 * Math.PI * k * i) / N;
        re += v * Math.cos(a);
        im -= v * Math.sin(a);
      }
      sum += re * re + im * im;
      bins++;
    }
  }
  return sum / bins;
}

describe('signal generators', () => {
  it('registers the four test signals and generates each', () => {
    expect(TEST_SIGNALS.map((t) => t.id)).toEqual(['pink', 'sine1k', 'sweep', 'click120']);
    for (const t of TEST_SIGNALS) expect(generate(t.id, SR).length).toBeGreaterThan(0);
  });

  it('has the expected lengths', () => {
    expect(pinkNoise(SR).length).toBe(SR * 4);
    expect(sine(SR).length).toBe(SR);
    expect(logSweep(SR).length).toBe(SR * 10);
    expect(click(SR).length).toBe(SR * 2);
  });

  it('sine has the right frequency and loops cleanly', () => {
    const s = sine(SR, 1000, 1);
    expect(zeroCrossings(s)).toBeGreaterThanOrEqual(1998);
    expect(zeroCrossings(s)).toBeLessThanOrEqual(2000);
    expect(Math.abs((s[0] ?? 0) - (s[s.length - 1] ?? 0))).toBeLessThan(
      0.25 * 2 * Math.PI * (1000 / SR) * 1.01,
    );
    expect(peak(s)).toBeCloseTo(0.25, 3);
  });

  it('sine snaps to a whole number of cycles for awkward sample rates', () => {
    const s = sine(44100, 1000, 1);
    expect(s.length).toBe(44100);
    const step = Math.abs((s[s.length - 1] ?? 0) - (s[0] ?? 0));
    expect(step).toBeLessThan(0.25 * 2 * Math.PI * (1000 / 44100) * 1.01);
  });

  it('pink noise is deterministic per seed, peaks at 0.5, and slopes down', () => {
    const a = pinkNoise(SR, 4, 1);
    const b = pinkNoise(SR, 4, 1);
    const c = pinkNoise(SR, 4, 2);
    expect(Array.from(a.subarray(0, 64))).toEqual(Array.from(b.subarray(0, 64)));
    expect(Array.from(a.subarray(0, 64))).not.toEqual(Array.from(c.subarray(0, 64)));
    expect(peak(a)).toBeCloseTo(0.5, 5);
    const low = bandPowerPerBin(a, 100, 200);
    const high = bandPowerPerBin(a, 6400, 12800);
    const db = 10 * Math.log10(low / high);
    expect(db).toBeGreaterThan(10);
  });

  it('sweep starts near f0 and ends near f1', () => {
    const s = logSweep(SR);
    const win = Math.round(0.1 * SR);
    const startHz = zeroCrossings(s, 0, win) / 2 / 0.1;
    const endHz = zeroCrossings(s, s.length - win) / 2 / 0.1;
    expect(startHz).toBeLessThan(60);
    expect(endHz).toBeGreaterThan(15000);
    expect(endHz).toBeLessThan(24000);
    expect(Math.abs(s[0] ?? 1)).toBeLessThan(1e-3);
  });

  it('click is 2 s at 120 BPM with 4 bursts, accented first', () => {
    const c = click(SR, 120, 1);
    expect(c.length / SR).toBe(2 * 1);
    const beat = SR / 2;
    const peaks: number[] = [];
    for (let b = 0; b < 4; b++) peaks.push(peak(c.subarray(b * beat, (b + 1) * beat)));
    expect(peaks[0]).toBeGreaterThan((peaks[1] ?? 0) * 1.5);
    expect(peaks[1]).toBeCloseTo(peaks[2] ?? 0, 5);
    // each beat's non-zero region is confined to the first ~5 ms
    for (let b = 0; b < 4; b++) {
      const tail = c.subarray(b * beat + Math.round(0.006 * SR), (b + 1) * beat);
      expect(peak(tail)).toBe(0);
    }
  });
});
