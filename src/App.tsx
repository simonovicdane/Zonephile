import { useState } from 'react';
import { APP_NAME, NOT_AFFILIATED_NOTICE } from './app-info';
import { startAudio } from './audio/context';

type AudioStatus = 'off' | 'starting' | 'running' | 'error';

export function App() {
  const [status, setStatus] = useState<AudioStatus>('off');

  async function onStart() {
    setStatus('starting');
    try {
      await startAudio();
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
        {status === 'error' && (
          <p role="alert" className="error">
            Audio could not start in this browser.
          </p>
        )}
      </header>
      <main className="app-main" aria-label="Mixer surface">
        <p className="placeholder">The mixer surface will appear here.</p>
      </main>
      <footer className="app-footer">
        <p data-testid="not-affiliated">{NOT_AFFILIATED_NOTICE}</p>
      </footer>
    </div>
  );
}
