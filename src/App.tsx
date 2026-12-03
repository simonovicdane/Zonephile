import { useState } from 'react';
import { APP_NAME, NOT_AFFILIATED_NOTICE } from './app-info';
import { startRuntime, type AudioRuntime } from './audio/runtime';
import { DrillPanel } from './drills/DrillPanel';
import { useLocateDrill } from './drills/useLocateDrill';
import type { OutputMode } from './engine/graph';
import { getMixer, MIXER_IDS } from './mixers';
import { MixerLoadError } from './schema/loader';
import type { ResolvedMixer } from './schema/types';
import { useMixerStore } from './state/store';
import { SurfaceRenderer } from './surface/SurfaceRenderer';
import { SourcesStrip } from './sources/SourcesStrip';
import './testing/expose';

type AudioStatus = 'off' | 'starting' | 'running' | 'error';

function loadDefaultMixer(): { mixer: ResolvedMixer | null; error: string | null } {
  try {
    const id = MIXER_IDS[0];
    if (!id) return { mixer: null, error: 'No mixers found.' };
    const mixer = getMixer(id);
    const store = useMixerStore.getState();
    if (store.mixer !== mixer) store.init(mixer);
    return { mixer, error: null };
  } catch (e) {
    const msg = e instanceof MixerLoadError ? e.errors.join('\n') : String(e);
    return { mixer: null, error: msg };
  }
}

// Exposed for e2e tests and debugging. Read-only use expected.
declare global {
  interface Window {
    __zonephileStore?: typeof useMixerStore;
  }
}
window.__zonephileStore = useMixerStore;

const initial = loadDefaultMixer();

export function App() {
  const [status, setStatus] = useState<AudioStatus>('off');
  const [runtime, setRuntime] = useState<AudioRuntime | null>(null);
  const [outputMode, setOutputMode] = useState<OutputMode>('master');
  const labelsVisible = useMixerStore((s) => s.labelsVisible);
  const setLabelsVisible = useMixerStore((s) => s.setLabelsVisible);
  const drill = useLocateDrill(initial.mixer);

  async function onStart() {
    setStatus('starting');
    try {
      if (!initial.mixer) throw new Error('no mixer');
      const rt = await startRuntime(initial.mixer);
      rt.engine.setOutputMode(outputMode);
      setRuntime(rt);
      setStatus('running');
    } catch {
      setStatus('error');
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>{APP_NAME}</h1>
        <button
          type="button"
          className="start-audio"
          onClick={onStart}
          disabled={status === 'starting' || status === 'running'}
        >
          {status === 'running' ? 'Audio running' : 'Start audio'}
        </button>
        <button
          type="button"
          className="toggle"
          aria-pressed={labelsVisible}
          disabled={drill.phase === 'running'}
          onClick={() => setLabelsVisible(!labelsVisible)}
        >
          Labels
        </button>
        <label className="output-mode">
          Output{' '}
          <select
            value={outputMode}
            onChange={(e) => {
              const m = e.target.value as OutputMode;
              setOutputMode(m);
              runtime?.engine.setOutputMode(m);
            }}
          >
            <option value="master">Master (speakers)</option>
            <option value="headphones">Headphones (cue)</option>
          </select>
        </label>
        {status === 'error' && (
          <p role="alert" className="error">
            Audio could not start in this browser.
          </p>
        )}
      </header>
      <main className="app-main" aria-label="Mixer surface">
        {initial.mixer ? (
          <>
            <SourcesStrip
              channels={initial.mixer.engine.channels}
              players={runtime?.players ?? null}
            />
            <DrillPanel mixer={initial.mixer} drill={drill} />
            <SurfaceRenderer mixer={initial.mixer} drill={drill.hooks} />
          </>
        ) : (
          <pre role="alert" className="error">
            {initial.error}
          </pre>
        )}
      </main>
      <footer className="app-footer">
        <p data-testid="not-affiliated">{NOT_AFFILIATED_NOTICE}</p>
      </footer>
    </div>
  );
}
