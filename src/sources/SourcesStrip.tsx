import { useRef, useState, useSyncExternalStore, type ChangeEvent } from 'react';
import { ChannelPlayer, type PlayerState } from './player';
import { TEST_SIGNALS, type TestSignal } from './signals';
import './sources.css';

type StripChannel = { id: string; kind: 'line' | 'mic'; name: string };

const IDLE_STATE: PlayerState = {
  name: null,
  kind: null,
  playing: false,
  loop: false,
  pitch: 0,
  duration: 0,
};
const noopSubscribe = (): (() => void) => () => {};
const idleState = (): PlayerState => IDLE_STATE;

function formatPitch(p: number): string {
  return `${p >= 0 ? '+' : '-'}${Math.abs(p).toFixed(1)}%`;
}

function SourceCard({ channel, player }: { channel: StripChannel; player: ChannelPlayer | null }) {
  const state = useSyncExternalStore(
    player ? player.subscribe : noopSubscribe,
    player ? player.getState : idleState,
  );
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const disabled = player === null;
  const hasSource = state.name !== null;

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !player) return;
    try {
      await player.loadFile(file);
      setError(null);
    } catch {
      setError('Could not decode that file.');
    }
  }

  function onSignal(e: ChangeEvent<HTMLSelectElement>) {
    const id = e.target.value as TestSignal;
    if (!player || !TEST_SIGNALS.some((t) => t.id === id)) return;
    player.loadTestSignal(id);
    setError(null);
  }

  return (
    <li className="source-card" data-testid={`source-${channel.id}`}>
      <div className="source-head">
        <span className="source-name">{channel.name}</span>
        <span className="source-current" title={state.name ?? undefined}>
          {error ?? state.name ?? 'No source'}
        </span>
      </div>
      <div className="source-row">
        {channel.kind === 'line' && (
          <label className="source-btn source-file" aria-disabled={disabled}>
            Load file
            <input
              ref={fileRef}
              type="file"
              accept="audio/*"
              disabled={disabled}
              onChange={(e) => void onFile(e)}
              aria-label={`Load audio file for ${channel.name}`}
            />
          </label>
        )}
        <select
          className="source-select"
          value=""
          disabled={disabled}
          onChange={onSignal}
          aria-label={`Test signal for ${channel.name}`}
        >
          <option value="">Test signal…</option>
          {TEST_SIGNALS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <div className="source-row">
        <button
          type="button"
          className="source-btn"
          aria-pressed={state.playing}
          disabled={disabled || !hasSource}
          onClick={() => (state.playing ? player?.pause() : player?.play())}
        >
          {state.playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          className="source-btn"
          aria-label="Back to start"
          disabled={disabled || !hasSource}
          onClick={() => player?.cueToStart()}
        >
          ⏮
        </button>
        <button
          type="button"
          className="source-btn"
          aria-pressed={state.loop}
          disabled={disabled || !hasSource}
          onClick={() => player?.setLoop(!state.loop)}
        >
          Loop
        </button>
      </div>
      {channel.kind === 'line' && (
        <div className="source-row source-pitch">
          <input
            type="range"
            min={-8}
            max={8}
            step={0.1}
            value={state.pitch}
            disabled={disabled}
            aria-label={`Pitch for ${channel.name}`}
            onChange={(e) => player?.setPitch(Number(e.target.value))}
            onDoubleClick={() => player?.setPitch(0)}
          />
          <output className="source-readout">{formatPitch(state.pitch)}</output>
        </div>
      )}
    </li>
  );
}

export function SourcesStrip({
  channels,
  players,
}: {
  channels: readonly StripChannel[];
  players: Readonly<Record<string, ChannelPlayer>> | null;
}) {
  return (
    <section className="sources-strip" aria-label="Sources">
      <div className="sources-title">
        <h2>Sources</h2>
        {players === null && <p className="sources-hint">Press Start audio to load sources.</p>}
      </div>
      <ul className="sources-grid">
        {channels.map((ch) => (
          <SourceCard key={ch.id} channel={ch} player={players?.[ch.id] ?? null} />
        ))}
      </ul>
    </section>
  );
}
