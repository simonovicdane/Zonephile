import type { useMixerStore } from '../../src/state/store';

declare global {
  interface Window {
    __zonephileStore?: typeof useMixerStore;
  }
}
