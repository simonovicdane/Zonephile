/**
 * Drill stats persistence. Browser storage is optional: every access is wrapped
 * so the drill still works when localStorage is missing, blocked or full.
 */
import type { ControlStats } from './logic';

export interface DrillData {
  version: 1;
  controls: Record<string, ControlStats>;
  rounds: { at: number; medianMs: number }[];
}

const MAX_ROUNDS = 50;

export const emptyDrillData = (): DrillData => ({ version: 1, controls: {}, rounds: [] });

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNonNegNum = (v: unknown): v is number => isFiniteNum(v) && v >= 0;
const isNonNegInt = (v: unknown): v is number => isNonNegNum(v) && Number.isInteger(v);

function parseControl(v: unknown): ControlStats | null {
  if (!isRecord(v)) return null;
  const { attempts, misses, times } = v;
  if (!isNonNegInt(attempts) || !isNonNegInt(misses) || !Array.isArray(times)) return null;
  const nums: number[] = [];
  for (const t of times) {
    if (!isNonNegNum(t)) return null;
    nums.push(t);
  }
  return { attempts, misses, times: nums };
}

function parseDrillData(v: unknown): DrillData {
  if (!isRecord(v) || v.version !== 1) return emptyDrillData();

  const controls: Record<string, ControlStats> = {};
  const rawControls = v.controls;
  if (isRecord(rawControls)) {
    for (const id of Object.keys(rawControls)) {
      if (id === '__proto__') continue;
      const stats = parseControl(rawControls[id]);
      if (stats) controls[id] = stats;
    }
  }

  const rounds: { at: number; medianMs: number }[] = [];
  const rawRounds: unknown = v.rounds;
  if (Array.isArray(rawRounds)) {
    for (const item of rawRounds) {
      if (!isRecord(item)) continue;
      const at = item.at;
      const medianMs = item.medianMs;
      if (isFiniteNum(at) && isFiniteNum(medianMs)) rounds.push({ at, medianMs });
    }
  }

  return { version: 1, controls, rounds: rounds.slice(-MAX_ROUNDS) };
}

/** Never throws. Any problem (no storage, bad JSON, wrong shape) yields empty data. */
export function loadDrillData(key: string): DrillData {
  let raw: unknown;
  try {
    raw = globalThis.localStorage.getItem(key);
  } catch {
    return emptyDrillData();
  }
  if (typeof raw !== 'string') return emptyDrillData();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyDrillData();
  }
  return parseDrillData(parsed);
}

/** Stores at most the last 50 rounds. Returns false instead of throwing. */
export function saveDrillData(key: string, data: DrillData): boolean {
  try {
    const capped: DrillData = { ...data, rounds: data.rounds.slice(-MAX_ROUNDS) };
    globalThis.localStorage.setItem(key, JSON.stringify(capped));
    return true;
  } catch {
    return false;
  }
}

/** Returns new data with one round appended; the oldest rounds beyond 50 are dropped. */
export function addRound(data: DrillData, at: number, medianMs: number): DrillData {
  return { ...data, rounds: [...data.rounds, { at, medianMs }].slice(-MAX_ROUNDS) };
}
