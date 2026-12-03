/**
 * Live audio runtime: one engine + one player per channel, kept in sync with the
 * store. Created after the user's "Start audio" gesture.
 */
import { MixerAudioEngine } from '../engine/graph';
import type { ResolvedMixer } from '../schema/types';
import { ChannelPlayer } from '../sources/player';
import { useMixerStore } from '../state/store';
import { startAudio } from './context';

export interface AudioRuntime {
  readonly engine: MixerAudioEngine;
  readonly players: Readonly<Record<string, ChannelPlayer>>;
  stop(): void;
}

let runtime: AudioRuntime | null = null;

export async function startRuntime(mixer: ResolvedMixer): Promise<AudioRuntime> {
  if (runtime) return runtime;
  const ctx = await startAudio();
  const engine = await MixerAudioEngine.create(ctx, mixer);
  engine.applyAll(useMixerStore.getState().values, true);

  // Push every store change to the engine.
  const unsubscribe = useMixerStore.subscribe((s, prev) => {
    if (s.values === prev.values) return;
    for (const id in s.values) {
      const v = s.values[id]!;
      if (v !== prev.values[id]) engine.applyControl(id, v.value);
    }
  });

  const players: Record<string, ChannelPlayer> = {};
  for (const ch of mixer.engine.channels) {
    players[ch.id] = new ChannelPlayer(ctx, engine.channelInput(ch.id));
  }

  // Meters: read analysers each frame and write the meter controls' positions.
  const meters = mixer.controls.filter((c) => c.type === 'meter');
  let raf = 0;
  const tick = () => {
    const { setNorm } = useMixerStore.getState();
    for (const m of meters) {
      if (m.type !== 'meter') continue;
      const n = engine.readMeter(m.bind);
      if (n !== null) setNorm(m.id, n);
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  runtime = {
    engine,
    players,
    stop() {
      cancelAnimationFrame(raf);
      unsubscribe();
      for (const p of Object.values(players)) p.dispose();
      runtime = null;
    },
  };
  return runtime;
}
