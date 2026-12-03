import type { useMixerStore } from '../../src/state/store';
import type { audioTestHooks } from '../../src/testing/expose';

declare global {
  interface Window {
    __zonephileStore?: typeof useMixerStore;
    __zonephileAudio?: typeof audioTestHooks;
  }
}
