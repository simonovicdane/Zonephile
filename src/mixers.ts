/**
 * Mixer registry. Every mixers/<id>/ folder is picked up automatically, so
 * adding a mixer needs no TypeScript change.
 */
import { loadMixer } from './schema/loader';
import type { ResolvedMixer } from './schema/types';

const surfaces = import.meta.glob<unknown>('../mixers/*/surface.json', {
  eager: true,
  import: 'default',
});
const engines = import.meta.glob<unknown>('../mixers/*/engine.json', {
  eager: true,
  import: 'default',
});

const idOf = (path: string) => path.split('/').at(-2)!;

export const MIXER_IDS: readonly string[] = Object.keys(surfaces).map(idOf).sort();

const cache = new Map<string, ResolvedMixer>();

export function getMixer(id: string): ResolvedMixer {
  const hit = cache.get(id);
  if (hit) return hit;
  const surface = surfaces[`../mixers/${id}/surface.json`];
  const engine = engines[`../mixers/${id}/engine.json`];
  if (surface === undefined || engine === undefined) throw new Error(`Unknown mixer "${id}"`);
  const mixer = loadMixer(surface, engine);
  cache.set(id, mixer);
  return mixer;
}
