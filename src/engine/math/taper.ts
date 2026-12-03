/**
 * Pure taper math: normalized control position (0..1) → engineering value.
 * No DOM or Web Audio here so Vitest can test it directly.
 */

/** [position 0..1, value]; value null means minus infinity dB. */
export type TablePoint = readonly [number, number | null];

export type ResolvedTaper =
  | { readonly type: 'linear' }
  | { readonly type: 'exp' }
  | { readonly type: 'table'; readonly points: readonly TablePoint[] };

export const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

export const dbToGain = (db: number): number => (db === -Infinity ? 0 : Math.pow(10, db / 20));
export const gainToDb = (g: number): number => (g <= 0 ? -Infinity : 20 * Math.log10(g));

/**
 * Piecewise-linear interpolation in dB. A segment that starts or ends at null
 * (−∞ dB) is interpolated in linear gain instead, so the level fades smoothly
 * to silence rather than jumping.
 */
export function tableDb(points: readonly TablePoint[], n: number): number {
  const x = clamp01(n);
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return -Infinity;
  if (x <= first[0]) return first[1] ?? -Infinity;
  if (x >= last[0]) return last[1] ?? -Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (x <= b[0]) {
      const t = b[0] === a[0] ? 1 : (x - a[0]) / (b[0] - a[0]);
      if (a[1] === null || b[1] === null) {
        const ga = a[1] === null ? 0 : dbToGain(a[1]);
        const gb = b[1] === null ? 0 : dbToGain(b[1]);
        return gainToDb(ga + (gb - ga) * t);
      }
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return last[1] ?? -Infinity;
}

/** Engineering value for a normalized position. */
export function taperValue(
  taper: ResolvedTaper,
  range: { readonly min: number; readonly max: number },
  n: number,
): number {
  const x = clamp01(n);
  switch (taper.type) {
    case 'linear':
      return range.min + (range.max - range.min) * x;
    case 'exp':
      return range.min * Math.pow(range.max / range.min, x);
    case 'table':
      return tableDb(taper.points, x);
  }
}
