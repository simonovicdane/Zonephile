/**
 * Pure metering math. No DOM or Web Audio here.
 */

/** Largest absolute sample in the buffer (0 for an empty buffer). */
export function peakAbs(buf: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]!);
    if (a > peak) peak = a;
  }
  return peak;
}

/**
 * Map a linear peak to a 0..1 meter position.
 * rel = 20·log10(peak) − zeroDbfs is dB relative to the meter's zero; the result is
 * (rel − lo) / (hi − lo), clamped to 0..1. A peak ≤ 0 maps to 0.
 */
export function peakToMeterNorm(
  peak: number,
  zeroDbfs: number,
  rangeDb: readonly [number, number],
): number {
  if (!(peak > 0)) return 0;
  const [lo, hi] = rangeDb;
  const rel = 20 * Math.log10(peak) - zeroDbfs;
  const n = (rel - lo) / (hi - lo);
  return n < 0 ? 0 : n > 1 ? 1 : n;
}
