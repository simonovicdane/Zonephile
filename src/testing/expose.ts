/**
 * Hooks for Playwright's offline-audio tests: lets a test build the real engine
 * inside an OfflineAudioContext in the page. Read-only helpers; no app state.
 */
import { MixerAudioEngine } from '../engine/graph';
import { Isolator } from '../engine/isolator';
import { getMixer, MIXER_IDS } from '../mixers';
import { deriveValue } from '../state/values';

export const audioTestHooks = { MixerAudioEngine, Isolator, getMixer, MIXER_IDS, deriveValue };

declare global {
  interface Window {
    __zonephileAudio?: typeof audioTestHooks;
  }
}
window.__zonephileAudio = audioTestHooks;
