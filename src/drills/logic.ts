/**
 * Pure logic for the Locate drill: per-control timing stats, weights and round
 * selection. No DOM, no storage, no logging, so Vitest can test it directly.
 */

export interface ControlStats {
  attempts: number;
  misses: number;
  /** Reaction times in ms, most recent last. */
  times: number[];
}

export type StatsMap = Readonly<Record<string, ControlStats>>;

export interface SlowRow {
  id: string;
  medianMs: number;
  attempts: number;
  misses: number;
}

const UNSEEN_WEIGHT = 2;
const RATIO_MIN = 0.25;
const RATIO_MAX = 3;

/** Own-property lookup, so ids such as "constructor" never resolve to Object.prototype. */
function own(stats: StatsMap, id: string): ControlStats | undefined {
  return Object.prototype.hasOwnProperty.call(stats, id) ? stats[id] : undefined;
}

/** Median of a list; NaN for an empty list. Does not mutate the input. */
export function median(xs: readonly number[]): number {
  const n = xs.length;
  if (n === 0) return NaN;
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  return n % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Returns a new map with one more attempt for `id`. The input is not touched. */
export function recordAttempt(
  stats: StatsMap,
  id: string,
  ms: number,
  missed: boolean,
  keep = 20,
): StatsMap {
  const prev = own(stats, id);
  const times = [...(prev?.times ?? []), ms];
  const cap = Math.max(0, Math.floor(keep));
  const kept = times.length > cap ? times.slice(times.length - cap) : times;
  const next: ControlStats = {
    attempts: (prev?.attempts ?? 0) + 1,
    misses: (prev?.misses ?? 0) + (missed ? 1 : 0),
    times: kept,
  };
  return { ...stats, [id]: next };
}

/** Median of every recorded time across all controls; NaN if there are none. */
export function globalMedianMs(stats: StatsMap): number {
  const all: number[] = [];
  for (const id of Object.keys(stats)) {
    const s = own(stats, id);
    if (!s) continue;
    for (const t of s.times) all.push(t);
  }
  return median(all);
}

/**
 * Sampling weight for one control. Unseen controls get a fixed 2. Otherwise the
 * weight rises with miss rate and with how slow the control is relative to the
 * global median. Always > 0.
 */
export function controlWeight(s: ControlStats | undefined, globalMedian: number): number {
  if (!s || s.attempts <= 0) return UNSEEN_WEIGHT;
  const missRate = s.misses / s.attempts;
  const m = median(s.times);
  const ratio =
    globalMedian > 0 && Number.isFinite(m)
      ? Math.min(RATIO_MAX, Math.max(RATIO_MIN, m / globalMedian))
      : 1;
  return 0.5 + 2 * missRate + ratio;
}

/**
 * Weighted sampling without replacement. When `n` exceeds the number of ids,
 * a new pass starts; the same id is never emitted twice in a row unless there
 * is only one distinct id (then repeats are unavoidable). Deterministic for a
 * given `rng`.
 */
export function buildRound(
  ids: readonly string[],
  stats: StatsMap,
  n: number,
  rng: () => number,
): string[] {
  const out: string[] = [];
  const pool = [...new Set(ids)];
  if (pool.length === 0) return out;

  const gm = globalMedianMs(stats);
  const weight = new Map<string, number>();
  for (const id of pool) weight.set(id, controlWeight(own(stats, id), gm));
  const w = (id: string): number => weight.get(id) ?? 1;

  const target = Math.max(0, Math.floor(n));
  let remaining: string[] = [];
  while (out.length < target) {
    if (remaining.length === 0) remaining = [...pool];
    const last = out[out.length - 1];
    const candidates =
      last !== undefined && remaining.length > 1
        ? remaining.filter((id) => id !== last)
        : remaining;

    const total = candidates.reduce((sum, id) => sum + w(id), 0);
    let r = rng() * total;
    let picked = candidates[candidates.length - 1]!;
    for (const id of candidates) {
      r -= w(id);
      if (r < 0) {
        picked = id;
        break;
      }
    }
    out.push(picked);
    remaining.splice(remaining.indexOf(picked), 1);
  }
  return out;
}

/** Controls with at least one recorded time, slowest median first, top `k`. */
export function slowest(stats: StatsMap, k: number): SlowRow[] {
  const rows: SlowRow[] = [];
  for (const id of Object.keys(stats)) {
    const s = own(stats, id);
    if (!s || s.times.length === 0) continue;
    rows.push({ id, medianMs: median(s.times), attempts: s.attempts, misses: s.misses });
  }
  rows.sort((a, b) => b.medianMs - a.medianMs);
  return rows.slice(0, Math.max(0, Math.floor(k)));
}

/** Small seeded PRNG (mulberry32). Returns values in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
