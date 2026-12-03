/**
 * Validates every mixers/<id>/ folder: schema checks for surface.json and
 * engine.json, then the full loader (template/repeat expansion, duplicate ids,
 * panel bounds, bind cross-checks). Exits non-zero on any failure.
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadMixer, MixerLoadError } from '../src/schema/loader';

const root = resolve(import.meta.dirname, '..');
const mixersDir = join(root, 'mixers');

const mixerIds = existsSync(mixersDir)
  ? readdirSync(mixersDir).filter((d) => statSync(join(mixersDir, d)).isDirectory())
  : [];

let failures = 0;
for (const id of mixerIds) {
  const dir = join(mixersDir, id);
  const extra = readdirSync(dir).filter(
    (f) => f.endsWith('.json') && f !== 'surface.json' && f !== 'engine.json',
  );
  for (const f of extra) {
    console.error(`✗ mixers/${id}/${f}: unexpected file (only surface.json and engine.json)`);
    failures++;
  }
  try {
    const surface: unknown = JSON.parse(readFileSync(join(dir, 'surface.json'), 'utf8'));
    const engine: unknown = JSON.parse(readFileSync(join(dir, 'engine.json'), 'utf8'));
    const mixer = loadMixer(surface, engine);
    if (mixer.surface.id !== id || mixer.engine.id !== id) {
      throw new MixerLoadError([`folder name "${id}" must match surface.id and engine.id`]);
    }
    console.log(`✓ mixers/${id} (${mixer.controls.length} controls)`);
  } catch (err) {
    failures++;
    console.error(`✗ mixers/${id}`);
    if (err instanceof MixerLoadError) for (const e of err.errors) console.error(`    ${e}`);
    else console.error(`    ${(err as Error).message}`);
  }
}

console.log(`validate: ${mixerIds.length} mixer(s), ${failures} failure(s).`);
process.exit(failures > 0 ? 1 : 0);
