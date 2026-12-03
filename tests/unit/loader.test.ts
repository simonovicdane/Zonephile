import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enginePaths, expandControls, loadMixer, MixerLoadError } from '../../src/schema/loader';
import type { MixerSurface } from '../../src/schema/generated';

const root = resolve(import.meta.dirname, '../..');
const readJson = (p: string): unknown => JSON.parse(readFileSync(join(root, p), 'utf8'));

const validSurface = () => readJson('tests/fixtures/valid/surface.json');
const validEngine = () => readJson('tests/fixtures/valid/engine.json');

function loadErrors(surface: unknown, engine: unknown = validEngine()): string[] {
  try {
    loadMixer(surface, engine);
  } catch (e) {
    if (e instanceof MixerLoadError) return [...e.errors];
    throw e;
  }
  return [];
}

describe('expansion', () => {
  it('expands a repeat group into concrete ids with x offsets', () => {
    const m = loadMixer(validSurface(), validEngine());
    expect(m.controls.map((c) => c.id)).toEqual([
      'ch1.gain',
      'ch1.cue',
      'ch1.assign',
      'ch2.gain',
      'ch2.cue',
      'ch2.assign',
      'master.level',
      'master.meter',
    ]);
    expect(m.byId.get('ch1.gain')!.x).toBe(10);
    expect(m.byId.get('ch2.gain')!.x).toBe(40);
  });

  it('substitutes {n} in id, bind, label and section', () => {
    const m = loadMixer(validSurface(), validEngine());
    const cue2 = m.byId.get('ch2.cue')!;
    expect(cue2.type).toBe('button');
    if (cue2.type !== 'button') return;
    expect(cue2.bind).toBe('ch2.cue');
    expect(cue2.label).toBe('CUE 2');
    expect(cue2.section).toBe('Channel 2');
  });

  it('merges template fields with per-control overrides winning', () => {
    const m = loadMixer(validSurface(), validEngine());
    const gain = m.byId.get('ch1.gain')!;
    const master = m.byId.get('master.level')!;
    if (gain.type !== 'knob' || master.type !== 'knob') throw new Error('expected knobs');
    expect(gain.label).toBe('GAIN'); // from template
    expect(gain.range).toEqual({ min: -10, max: 10 }); // from template
    expect(master.label).toBe('MASTER'); // override
    expect(master.range).toEqual({ min: -60, max: 0 }); // override
    expect(master.default).toBe(0.75); // override
    expect(master.sweepDeg).toBe(300); // template survives override
  });

  it('applies dy and nested repeats', () => {
    const surface = {
      ...(validSurface() as MixerSurface),
      controls: [
        {
          repeat: { count: 2, dy: 5, idPattern: 'row{n}' },
          children: [
            {
              repeat: { count: 3, dx: 2, idPattern: 'c{n}' },
              children: [{ id: 'dot', type: 'label', text: '{n}', x: 1, y: 1 }],
            },
          ],
        },
      ],
    } as MixerSurface;
    const out = expandControls(surface);
    expect(out.map((c) => `${c.id}:${c.x},${c.y}:${c.text}`)).toEqual([
      'row1.c1.dot:1,1:1',
      'row1.c2.dot:3,1:2',
      'row1.c3.dot:5,1:3',
      'row2.c1.dot:1,6:1',
      'row2.c2.dot:3,6:2',
      'row2.c3.dot:5,6:3',
    ]);
  });
});

describe('invalid fixtures', () => {
  const dir = join(root, 'tests/fixtures/invalid');
  const expected = readJson('tests/fixtures/invalid/expected.json') as Record<string, string>;
  const files = readdirSync(dir).filter((f) => f.endsWith('.surface.json'));

  it('covers the required cases', () => {
    const names = files.map((f) => f.replace('.surface.json', ''));
    for (const c of ['missing-id', 'duplicate-id', 'unknown-type', 'bad-bind', 'x-outside-panel']) {
      expect(names).toContain(c);
    }
  });

  for (const f of files) {
    const name = f.replace('.surface.json', '');
    it(`rejects ${name} with a readable error`, () => {
      const errors = loadErrors(readJson(`tests/fixtures/invalid/${f}`));
      expect(errors.length).toBeGreaterThan(0);
      const want = expected[name];
      expect(want, `expected.json has no entry for ${name}`).toBeTruthy();
      expect(errors.join('\n')).toContain(want);
      // Readable: no raw JSON-pointer-only lines; every error names where it is.
      for (const e of errors)
        expect(e).toMatch(/^(surface|engine|control|controls|engine path|template)/);
    });
  }
});

describe('real mixers', () => {
  const mixersDir = join(root, 'mixers');
  for (const id of readdirSync(mixersDir)) {
    describe(id, () => {
      const surface = readJson(`mixers/${id}/surface.json`);
      const engine = readJson(`mixers/${id}/engine.json`);

      it('loads cleanly', () => {
        expect(loadErrors(surface, engine)).toEqual([]);
      });

      it('every bind resolves and every engine path has a control (no orphans)', () => {
        const m = loadMixer(surface, engine);
        const paths = enginePaths(m.engine);
        const binds = new Set(
          m.controls.flatMap((c) => ('bind' in c && c.bind !== undefined ? [c.bind] : [])),
        );
        for (const b of binds) expect(paths.has(b), `bind ${b}`).toBe(true);
        for (const p of paths.keys()) expect(binds.has(p), `path ${p}`).toBe(true);
      });

      it('meta carries the non-affiliation flag and no brand outside modeledOn', () => {
        const s = surface as MixerSurface;
        expect(s.meta.notAffiliated).toBe(true);
        // modeledOn is the one allowed place. The mixer id/folder name follows the
        // plan's "<model>-style" convention and is checked by Dane at checkpoint 1.
        const { modeledOn: _modeledOn, ...rest } = s.meta;
        const { id: _sid, ...sRest } = s;
        const { id: _eid, ...eRest } = engine as { id: string };
        const text = JSON.stringify({ ...sRest, meta: rest }) + JSON.stringify(eRest);
        expect(text).not.toMatch(/xone|allen\s*&\s*heath|a&h|pioneer|djm/i);
      });
    });
  }
});
