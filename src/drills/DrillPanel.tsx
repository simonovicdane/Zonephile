/**
 * Locate drill UI: start/stop, the current prompt, and the results panel.
 */
import type { ResolvedMixer } from '../schema/types';
import { median, slowest } from './logic';
import { promptText } from './prompt';
import type { LocateDrill } from './useLocateDrill';

const secs = (ms: number): string => (Number.isFinite(ms) ? `${(ms / 1000).toFixed(2)} s` : '—');

export function DrillPanel({ mixer, drill }: { mixer: ResolvedMixer; drill: LocateDrill }) {
  const nameOf = (id: string): string => {
    const c = mixer.byId.get(id);
    return c ? promptText(c) : id;
  };
  const target = drill.target ? mixer.byId.get(drill.target) : undefined;
  const slow = slowest(drill.data.controls, 5);
  const recent = drill.data.rounds.slice(-5).reverse();

  return (
    <section className="drill" aria-label="Locate drill">
      <div className="drill-bar">
        {drill.phase === 'running' ? (
          <button type="button" className="toggle" onClick={drill.stop}>
            Stop drill
          </button>
        ) : (
          <button type="button" className="start-drill" onClick={drill.start}>
            {drill.phase === 'results' ? 'New round' : 'Locate drill'}
          </button>
        )}
        {drill.phase === 'running' && target ? (
          <p className="drill-prompt" aria-live="polite">
            <span className="drill-count">
              {drill.index + 1} / {drill.total}
            </span>{' '}
            Find:{' '}
            <strong data-testid="drill-prompt" data-target-id={target.id}>
              {promptText(target)}
            </strong>
          </p>
        ) : null}
        {drill.phase === 'idle' ? (
          <p className="drill-hint">
            Click the control named in the prompt. Tab + Enter works too.
          </p>
        ) : null}
        {!drill.saved ? (
          <p className="drill-hint" role="status">
            Stats can&apos;t be saved in this browser; they last until you reload.
          </p>
        ) : null}
      </div>

      {drill.phase === 'results' ? (
        <div className="drill-results" data-testid="drill-results">
          <h2>Round done</h2>
          <p>
            Median this round:{' '}
            <strong data-testid="round-median">
              {secs(median(drill.results.map((r) => r.ms)))}
            </strong>
            {' · '}
            {drill.results.filter((r) => r.missed).length} missed
          </p>
          <div className="drill-cols">
            <div>
              <h3>Slowest controls</h3>
              <ol data-testid="slowest">
                {slow.map((r) => (
                  <li key={r.id}>
                    {nameOf(r.id)} — {secs(r.medianMs)}
                    {r.misses ? ` (${r.misses}/${r.attempts} missed)` : ''}
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h3>Recent rounds (median)</h3>
              <ol data-testid="recent-rounds">
                {recent.map((r) => (
                  <li key={r.at}>{secs(r.medianMs)}</li>
                ))}
              </ol>
            </div>
          </div>
          <details>
            <summary>This round&apos;s timings</summary>
            <ol data-testid="round-times">
              {drill.results.map((r, i) => (
                <li key={i}>
                  {nameOf(r.id)} — {secs(r.ms)}
                  {r.missed ? ' (missed first)' : ''}
                </li>
              ))}
            </ol>
          </details>
        </div>
      ) : null}
    </section>
  );
}
