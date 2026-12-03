import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildRound,
  controlWeight,
  globalMedianMs,
  median,
  mulberry32,
  recordAttempt,
  slowest,
  type StatsMap,
} from '../../src/drills/logic';
import {
  addRound,
  emptyDrillData,
  loadDrillData,
  saveDrillData,
  type DrillData,
} from '../../src/drills/storage';

const KEY = 'zonephile.drill.test';

class FakeStorage {
  protected items = new Map<string, string>();
  getItem(k: string): string | null {
    return this.items.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.items.set(k, v);
  }
  removeItem(k: string): void {
    this.items.delete(k);
  }
}

class ThrowingGetStorage extends FakeStorage {
  override getItem(): string | null {
    throw new Error('getItem blocked');
  }
}

class ThrowingSetStorage extends FakeStorage {
  override setItem(): void {
    throw new Error('QuotaExceededError');
  }
}

// Each test installs its own fake localStorage on globalThis and restores the original after.
let original: PropertyDescriptor | undefined;

beforeEach(() => {
  original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
});

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else delete (globalThis as { localStorage?: unknown }).localStorage;
});

function installStorage(value: unknown): void {
  Object.defineProperty(globalThis, 'localStorage', {
    value,
    configurable: true,
    writable: true,
  });
}

describe('median', () => {
  it('handles odd length', () => {
    expect(median([3, 1, 2])).toBe(2);
  });

  it('averages the two middle values for even length', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('is NaN for empty input', () => {
    expect(median([])).toBeNaN();
  });

  it('does not mutate its input', () => {
    const xs = [3, 1, 2];
    median(xs);
    expect(xs).toEqual([3, 1, 2]);
  });
});

describe('recordAttempt', () => {
  it('returns a new map and leaves the input untouched', () => {
    const before: StatsMap = { a: { attempts: 1, misses: 0, times: [100] } };
    const snapshot = JSON.parse(JSON.stringify(before)) as unknown;
    const after = recordAttempt(before, 'a', 200, true);
    expect(before).toEqual(snapshot);
    expect(after).not.toBe(before);
    expect(after.a).toEqual({ attempts: 2, misses: 1, times: [100, 200] });
  });

  it('creates an entry for an unseen id and counts a hit without a miss', () => {
    const after = recordAttempt({}, 'b', 50, false);
    expect(after).toEqual({ b: { attempts: 1, misses: 0, times: [50] } });
  });

  it('keeps only the last `keep` times', () => {
    let s: StatsMap = {};
    for (let i = 1; i <= 5; i++) s = recordAttempt(s, 'x', i * 10, false, 3);
    expect(s.x).toEqual({ attempts: 5, misses: 0, times: [30, 40, 50] });
  });

  it('defaults to keeping 20 times', () => {
    let s: StatsMap = {};
    for (let i = 0; i < 25; i++) s = recordAttempt(s, 'x', i, false);
    expect(s.x?.times).toHaveLength(20);
    expect(s.x?.times[0]).toBe(5);
  });
});

describe('globalMedianMs', () => {
  it('is the median across all controls, NaN when none', () => {
    const stats: StatsMap = {
      a: { attempts: 3, misses: 0, times: [100, 300, 200] },
      b: { attempts: 3, misses: 0, times: [500, 50, 60] },
    };
    expect(globalMedianMs(stats)).toBe(150);
    expect(globalMedianMs({})).toBeNaN();
  });
});

describe('controlWeight', () => {
  it('gives an unseen control weight 2', () => {
    expect(controlWeight(undefined, 100)).toBe(2);
    expect(controlWeight({ attempts: 0, misses: 0, times: [] }, 100)).toBe(2);
  });

  it('weights a control with many misses above one with none', () => {
    const noMiss = { attempts: 10, misses: 0, times: [100] };
    const manyMiss = { attempts: 10, misses: 8, times: [100] };
    expect(controlWeight(manyMiss, 100)).toBeGreaterThan(controlWeight(noMiss, 100));
  });

  it('weights a slow control above a fast one', () => {
    const fast = { attempts: 5, misses: 0, times: [50] };
    const slow = { attempts: 5, misses: 0, times: [300] };
    expect(controlWeight(slow, 100)).toBeGreaterThan(controlWeight(fast, 100));
    expect(controlWeight(fast, 100)).toBeCloseTo(1, 10);
    expect(controlWeight(slow, 100)).toBeCloseTo(3.5, 10);
  });

  it('stays positive, and falls back to a neutral time ratio without a usable global median', () => {
    expect(controlWeight({ attempts: 1, misses: 0, times: [0.0001] }, 1e9)).toBeGreaterThan(0);
    expect(controlWeight({ attempts: 2, misses: 0, times: [100] }, NaN)).toBeCloseTo(1.5, 10);
  });
});

describe('buildRound', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];

  it('returns n ids, all drawn from ids', () => {
    const r = buildRound(ids, {}, 12, mulberry32(1));
    expect(r).toHaveLength(12);
    for (const id of r) expect(ids).toContain(id);
  });

  it('has no duplicates when n <= ids.length', () => {
    expect(new Set(buildRound(ids, {}, 5, mulberry32(2))).size).toBe(5);
    expect(new Set(buildRound(ids, {}, 3, mulberry32(3))).size).toBe(3);
  });

  it('never repeats an id back to back when n > ids.length', () => {
    for (const pool of [['a', 'b', 'c'], ['x', 'y'], ids]) {
      const r = buildRound(pool, {}, 60, mulberry32(7));
      expect(r).toHaveLength(60);
      for (let i = 1; i < r.length; i++) expect(r[i]).not.toBe(r[i - 1]);
    }
  });

  it('is deterministic for a given seed', () => {
    const stats: StatsMap = {
      a: { attempts: 4, misses: 2, times: [200, 400] },
      c: { attempts: 1, misses: 0, times: [900] },
    };
    expect(buildRound(ids, stats, 10, mulberry32(42))).toEqual(
      buildRound(ids, stats, 10, mulberry32(42)),
    );
  });

  it('picks the slow control clearly more often than the fast one', () => {
    const stats: StatsMap = {
      fast: { attempts: 3, misses: 0, times: [10, 10, 10] },
      slow: { attempts: 3, misses: 0, times: [1000, 1000, 1000] },
    };
    const rng = mulberry32(99);
    let slowCount = 0;
    const rounds = 2000;
    for (let i = 0; i < rounds; i++) {
      if (buildRound(['fast', 'slow'], stats, 1, rng)[0] === 'slow') slowCount++;
    }
    expect(slowCount / rounds).toBeGreaterThan(0.6);
  });
});

describe('slowest', () => {
  const stats: StatsMap = {
    a: { attempts: 3, misses: 1, times: [100, 300, 200] },
    b: { attempts: 1, misses: 0, times: [500] },
    c: { attempts: 0, misses: 0, times: [] },
    d: { attempts: 2, misses: 0, times: [50, 60] },
  };

  it('orders by median time, slowest first, skipping controls with no times', () => {
    const rows = slowest(stats, 10);
    expect(rows.map((r) => r.id)).toEqual(['b', 'a', 'd']);
    expect(rows.map((r) => r.medianMs)).toEqual([500, 200, 55]);
    expect(rows[1]).toEqual({ id: 'a', medianMs: 200, attempts: 3, misses: 1 });
  });

  it('returns at most k rows', () => {
    expect(slowest(stats, 2).map((r) => r.id)).toEqual(['b', 'a']);
    expect(slowest(stats, 0)).toEqual([]);
  });
});

describe('mulberry32', () => {
  it('produces the same sequence for the same seed, all in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('storage', () => {
  it('round-trips data through localStorage', () => {
    installStorage(new FakeStorage());
    const d: DrillData = addRound(
      { ...emptyDrillData(), controls: { fast: { attempts: 2, misses: 1, times: [120, 340] } } },
      1000,
      230,
    );
    expect(saveDrillData(KEY, d)).toBe(true);
    expect(loadDrillData(KEY)).toEqual(d);
  });

  it('returns empty data when the localStorage getter throws', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    expect(loadDrillData(KEY)).toEqual(emptyDrillData());
    expect(saveDrillData(KEY, emptyDrillData())).toBe(false);
  });

  it('returns empty data when there is no localStorage at all', () => {
    installStorage(undefined);
    expect(loadDrillData(KEY)).toEqual(emptyDrillData());
    expect(saveDrillData(KEY, emptyDrillData())).toBe(false);
  });

  it('returns empty data when getItem throws', () => {
    installStorage(new ThrowingGetStorage());
    expect(loadDrillData(KEY)).toEqual(emptyDrillData());
  });

  it('returns empty data for invalid JSON', () => {
    const s = new FakeStorage();
    s.setItem(KEY, '{not json');
    installStorage(s);
    expect(loadDrillData(KEY)).toEqual(emptyDrillData());
  });

  it('returns empty data when the version is not 1', () => {
    const s = new FakeStorage();
    s.setItem(KEY, JSON.stringify({ version: 2, controls: {}, rounds: [] }));
    installStorage(s);
    expect(loadDrillData(KEY)).toEqual(emptyDrillData());
  });

  it('drops invalid control entries and invalid rounds', () => {
    const s = new FakeStorage();
    s.setItem(
      KEY,
      JSON.stringify({
        version: 1,
        controls: {
          good: { attempts: 1, misses: 0, times: [5] },
          badAttempts: { attempts: 'x', misses: 0, times: [] },
          badTime: { attempts: 1, misses: 0, times: [5, 'a'] },
          badShape: 7,
        },
        rounds: [{ at: 1, medianMs: 2 }, { at: 'x', medianMs: 2 }, null],
      }),
    );
    installStorage(s);
    expect(loadDrillData(KEY)).toEqual({
      version: 1,
      controls: { good: { attempts: 1, misses: 0, times: [5] } },
      rounds: [{ at: 1, medianMs: 2 }],
    });
  });

  it('saveDrillData returns false when setItem throws', () => {
    installStorage(new ThrowingSetStorage());
    expect(saveDrillData(KEY, emptyDrillData())).toBe(false);
  });

  it('saveDrillData stores at most the last 50 rounds', () => {
    installStorage(new FakeStorage());
    const rounds = Array.from({ length: 60 }, (_, i) => ({ at: i, medianMs: i }));
    expect(saveDrillData(KEY, { ...emptyDrillData(), rounds })).toBe(true);
    const loaded = loadDrillData(KEY);
    expect(loaded.rounds).toHaveLength(50);
    expect(loaded.rounds[0]).toEqual({ at: 10, medianMs: 10 });
  });

  it('addRound caps rounds at 50 and does not mutate its input', () => {
    let d = emptyDrillData();
    for (let i = 0; i < 60; i++) d = addRound(d, i, i * 10);
    expect(d.rounds).toHaveLength(50);
    expect(d.rounds[0]).toEqual({ at: 10, medianMs: 100 });
    expect(d.rounds[49]).toEqual({ at: 59, medianMs: 590 });

    const before = emptyDrillData();
    const after = addRound(before, 1, 2);
    expect(before.rounds).toHaveLength(0);
    expect(after.rounds).toEqual([{ at: 1, medianMs: 2 }]);
  });
});
