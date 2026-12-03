/**
 * Locate drill state machine: a round of prompts, click (or Enter) the named
 * control, per-control timings saved to optional storage.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ResolvedMixer } from '../schema/types';
import { useMixerStore } from '../state/store';
import type { DrillHooks, DrillMark } from '../surface/SurfaceRenderer';
import { buildRound, median, recordAttempt } from './logic';
import { drillableIds } from './prompt';
import { addRound, loadDrillData, saveDrillData, type DrillData } from './storage';

export const ROUND_SIZE = 15;
const FLASH_MS = 450;
const PULSE_AFTER_MS = 2000;

export type DrillPhase = 'idle' | 'running' | 'results';

export interface PromptResult {
  id: string;
  ms: number;
  missed: boolean;
}

export interface LocateDrill {
  phase: DrillPhase;
  /** Control id currently asked for, while running. */
  target: string | null;
  index: number;
  total: number;
  results: readonly PromptResult[];
  data: DrillData;
  /** False when the last save to browser storage failed (stats are session-only). */
  saved: boolean;
  hooks: DrillHooks | undefined;
  start(): void;
  stop(): void;
}

export function useLocateDrill(mixer: ResolvedMixer | null, rng: () => number = Math.random) {
  const key = `zonephile.drill.locate.${mixer?.surface.id ?? 'none'}`;
  const [data, setData] = useState<DrillData>(() => loadDrillData(key));
  const [saved, setSaved] = useState(true);
  const [phase, setPhase] = useState<DrillPhase>('idle');
  const [round, setRound] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<PromptResult[]>([]);
  const [marks, setMarks] = useState<Record<string, DrillMark>>({});

  const promptStart = useRef(0);
  const missedThis = useRef(false);
  const labelsBefore = useRef(true);
  const timers = useRef<number[]>([]);
  const pulseTimer = useRef<number | null>(null);
  // Mirror of state for the pick handler, so rapid picks never see stale values.
  const live = useRef({ phase, round, index, data, results });
  live.current = { phase, round, index, data, results };

  const clearTimers = () => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
    if (pulseTimer.current !== null) window.clearTimeout(pulseTimer.current);
    pulseTimer.current = null;
  };
  useEffect(() => clearTimers, []);

  const flash = (id: string, mark: DrillMark) => {
    setMarks((m) => ({ ...m, [id]: mark }));
    const t = window.setTimeout(() => {
      setMarks((m) => {
        if (m[id] !== mark) return m;
        const next = { ...m };
        delete next[id];
        return next;
      });
    }, FLASH_MS);
    timers.current.push(t);
  };

  const persist = (d: DrillData) => {
    setData(d);
    setSaved(saveDrillData(key, d));
  };

  const finish = (d: DrillData, all: PromptResult[]) => {
    const withRound = addRound(d, Date.now(), median(all.map((r) => r.ms)));
    persist(withRound);
    setPhase('results');
    useMixerStore.getState().setLabelsVisible(labelsBefore.current);
  };

  const start = useCallback(() => {
    if (!mixer) return;
    clearTimers();
    const ids = drillableIds(mixer.controls);
    const r = buildRound(ids, live.current.data.controls, ROUND_SIZE, rng);
    const store = useMixerStore.getState();
    if (live.current.phase !== 'running') labelsBefore.current = store.labelsVisible;
    store.setLabelsVisible(false);
    setRound(r);
    setIndex(0);
    setResults([]);
    setMarks({});
    missedThis.current = false;
    promptStart.current = performance.now();
    setPhase('running');
  }, [mixer, rng]);

  const stop = useCallback(() => {
    clearTimers();
    setMarks({});
    if (live.current.phase === 'running') {
      useMixerStore.getState().setLabelsVisible(labelsBefore.current);
    }
    setPhase('idle');
  }, []);

  const onPick = useCallback(
    (id: string) => {
      const { phase: p, round: r, index: i, data: d, results: res } = live.current;
      if (p !== 'running') return;
      const target = r[i];
      if (!target) return;

      if (id !== target) {
        missedThis.current = true;
        flash(id, 'wrong');
        if (pulseTimer.current === null) {
          pulseTimer.current = window.setTimeout(() => {
            setMarks((m) => ({ ...m, [target]: 'pulse' }));
          }, PULSE_AFTER_MS);
        }
        return;
      }

      const ms = Math.round(performance.now() - promptStart.current);
      const missed = missedThis.current;
      if (pulseTimer.current !== null) window.clearTimeout(pulseTimer.current);
      pulseTimer.current = null;
      setMarks((m) => {
        const next = { ...m };
        delete next[target];
        return next;
      });
      flash(id, 'correct');

      const all = [...res, { id, ms, missed }];
      const nextData: DrillData = {
        ...d,
        controls: { ...recordAttempt(d.controls, id, ms, missed) },
      };
      setResults(all);
      missedThis.current = false;
      promptStart.current = performance.now();
      // Keep the mirror current for a pick that lands before the next render.
      live.current = { ...live.current, index: i + 1, data: nextData, results: all };

      if (i + 1 >= r.length) {
        finish(nextData, all);
      } else {
        persist(nextData);
        setIndex(i + 1);
      }
    },
    // flash/persist/finish only touch refs, setters and `key`.
    [key],
  );

  const hooks = useMemo<DrillHooks | undefined>(
    () => (phase === 'running' ? { onPick, marks } : undefined),
    [phase, onPick, marks],
  );

  const drill: LocateDrill = {
    phase,
    target: phase === 'running' ? (round[index] ?? null) : null,
    index,
    total: round.length,
    results,
    data,
    saved,
    hooks,
    start,
    stop,
  };
  return drill;
}
