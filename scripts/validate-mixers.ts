/**
 * Validates every mixers/<id>/<file>.json against schemas/<file>.schema.json.
 * Exits non-zero on any invalid file. In M0 there are no mixers yet.
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';

const addFormats = addFormatsModule as unknown as (ajv: Ajv2020) => Ajv2020;

const root = resolve(import.meta.dirname, '..');
const schemasDir = join(root, 'schemas');
const mixersDir = join(root, 'mixers');

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);

const validators = new Map<string, ReturnType<typeof ajv.compile>>();
if (existsSync(schemasDir)) {
  for (const f of readdirSync(schemasDir).filter((n) => n.endsWith('.schema.json'))) {
    const schema = JSON.parse(readFileSync(join(schemasDir, f), 'utf8'));
    validators.set(f.replace('.schema.json', ''), ajv.compile(schema));
  }
}

const mixerIds = existsSync(mixersDir)
  ? readdirSync(mixersDir).filter((d) => statSync(join(mixersDir, d)).isDirectory())
  : [];

let failures = 0;
let checked = 0;
for (const id of mixerIds) {
  for (const f of readdirSync(join(mixersDir, id)).filter((n) => n.endsWith('.json'))) {
    const kind = f.replace('.json', '');
    const validate = validators.get(kind);
    const path = `mixers/${id}/${f}`;
    if (!validate) {
      console.error(`✗ ${path}: no schema schemas/${kind}.schema.json`);
      failures++;
      continue;
    }
    const data = JSON.parse(readFileSync(join(mixersDir, id, f), 'utf8'));
    checked++;
    if (validate(data)) {
      console.log(`✓ ${path}`);
    } else {
      failures++;
      console.error(`✗ ${path}`);
      for (const e of validate.errors ?? [])
        console.error(`    ${e.instancePath || '/'} ${e.message}`);
    }
  }
}

console.log(`validate: ${checked} file(s) checked, ${failures} failure(s).`);
process.exit(failures > 0 ? 1 : 0);
