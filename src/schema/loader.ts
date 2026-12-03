/**
 * Mixer loader: validate raw JSON → expand templates and repeat groups →
 * validate each resolved control → cross-check binds against the engine →
 * return a flat, typed control list. Nothing mixer-specific lives here.
 */
import type { ErrorObject } from 'ajv';
import type { ResolvedTaper, TablePoint } from '../engine/math/taper';
import { createAjv, ENGINE_SCHEMA_ID, RESOLVED_CONTROL_REF, SURFACE_SCHEMA_ID } from './ajv';
import type {
  ControlFields,
  MixerEngine,
  MixerSurface,
  Node,
  RepeatGroup,
  Taper,
} from './generated';
import type { EnginePath, ResolvedControl, ResolvedMixer } from './types';

export class MixerLoadError extends Error {
  constructor(readonly errors: readonly string[]) {
    super(`Mixer failed to load:\n  ${errors.join('\n  ')}`);
    this.name = 'MixerLoadError';
  }
}

let ajvSingleton: ReturnType<typeof createAjv> | null = null;
const ajv = () => (ajvSingleton ??= createAjv());

function formatAjvErrors(where: string, errors: ErrorObject[] | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of errors ?? []) {
    // if/then and oneOf wrappers add noise; the leaf errors carry the meaning.
    if (e.keyword === 'if' || e.keyword === 'oneOf' || e.keyword === 'allOf') continue;
    let msg = e.message ?? 'is invalid';
    if (e.keyword === 'additionalProperties') {
      msg = `has unknown field "${(e.params as { additionalProperty: string }).additionalProperty}"`;
    } else if (e.keyword === 'enum') {
      msg = `must be one of ${(e.params as { allowedValues: unknown[] }).allowedValues.map((v) => JSON.stringify(v)).join(', ')}`;
    }
    const line = `${where}${e.instancePath || ''}: ${msg}`;
    if (!seen.has(line)) {
      seen.add(line);
      out.push(line);
    }
  }
  return out;
}

/** All engine parameter paths, generated from channels × channel kinds + globals. */
export function enginePaths(engine: MixerEngine): Map<string, EnginePath> {
  const paths = new Map<string, EnginePath>();
  for (const ch of engine.channels) {
    const kind = engine.channelKinds[ch.kind];
    for (const p of kind?.params ?? []) {
      const path = `${ch.id}.${p.path}`;
      paths.set(path, { ...p, path, channel: ch.id });
    }
  }
  for (const p of engine.globalParams) paths.set(p.path, { ...p });
  return paths;
}

const STRING_FIELDS = [
  'id',
  'bind',
  'label',
  'section',
  'text',
  'tooltip',
  'name',
  'exclusiveGroup',
] as const satisfies readonly (keyof ControlFields)[];

interface ExpandCtx {
  n: number | null;
  dx: number;
  dy: number;
  idPrefix: string;
}

const isRepeat = (node: Node): node is RepeatGroup => 'repeat' in node;

function substitute(s: string, n: number | null): string {
  return n === null ? s : s.replaceAll('{n}', String(n));
}

/** Expand templates and repeat groups into flat control field objects. */
export function expandControls(
  surface: MixerSurface,
  errors: string[] = [],
): (ControlFields & { id: string })[] {
  const templates = surface.templates ?? {};
  const out: (ControlFields & { id: string })[] = [];

  const walk = (nodes: readonly Node[], ctx: ExpandCtx, where: string) => {
    nodes.forEach((node, i) => {
      const at = `${where}[${i}]`;
      if (isRepeat(node)) {
        const { count, start = 1, dx = 0, dy = 0, idPattern } = node.repeat;
        for (let k = 0; k < count; k++) {
          const n = start + k;
          const prefix = idPattern ? substitute(idPattern, n) : '';
          walk(
            node.children,
            {
              n,
              dx: ctx.dx + dx * k,
              dy: ctx.dy + dy * k,
              idPrefix: [ctx.idPrefix, prefix].filter(Boolean).join('.'),
            },
            `${at}.children`,
          );
        }
        return;
      }
      let merged: ControlFields = { ...node };
      if (node.use !== undefined) {
        const tpl = templates[node.use];
        if (!tpl) {
          errors.push(`${at}: unknown template "${node.use}"`);
          return;
        }
        if (tpl.use !== undefined) {
          errors.push(`template "${node.use}": templates cannot use other templates`);
          return;
        }
        merged = { ...tpl, ...node };
      }
      delete merged.use;
      for (const f of STRING_FIELDS) {
        const v = merged[f];
        if (typeof v === 'string') merged[f] = substitute(v, ctx.n);
      }
      if (merged.id === undefined) {
        errors.push(`${at}: control has no id`);
        return;
      }
      if (ctx.idPrefix) merged.id = `${ctx.idPrefix}.${merged.id}`;
      if (typeof merged.x === 'number') merged.x += ctx.dx;
      if (typeof merged.y === 'number') merged.y += ctx.dy;
      out.push(merged as ControlFields & { id: string });
    });
  };

  walk(surface.controls, { n: null, dx: 0, dy: 0, idPrefix: '' }, 'controls');
  return out;
}

function resolveTaper(t: Taper, engine: MixerEngine): ResolvedTaper {
  if (t.type !== 'engine') return { type: t.type };
  const table =
    t.ref === 'isolator.knobTaper' ? engine.isolator.knobTaper : engine.channelFader.taperDb;
  return { type: 'table', points: table.value as TablePoint[] };
}

const BIND_KIND: Record<string, EnginePath['kind']> = {
  knob: 'continuous',
  fader: 'continuous',
  crossfader: 'continuous',
  button: 'bool',
  'button-group': 'enum',
  switch: 'enum',
  meter: 'meter',
};

/** Load and fully check a mixer. Throws MixerLoadError listing every problem found. */
export function loadMixer(surfaceJson: unknown, engineJson: unknown): ResolvedMixer {
  const a = ajv();
  const errors: string[] = [];

  const vSurface = a.getSchema(SURFACE_SCHEMA_ID)!;
  const vEngine = a.getSchema(ENGINE_SCHEMA_ID)!;
  if (!vSurface(surfaceJson)) errors.push(...formatAjvErrors('surface', vSurface.errors));
  if (!vEngine(engineJson)) errors.push(...formatAjvErrors('engine', vEngine.errors));
  if (errors.length) throw new MixerLoadError(errors);

  const surface = surfaceJson as MixerSurface;
  const engine = engineJson as MixerEngine;
  const paths = enginePaths(engine);

  // Channels must reference a declared kind.
  for (const ch of engine.channels) {
    if (!engine.channelKinds[ch.kind]) {
      errors.push(`engine.channels: "${ch.id}" uses kind "${ch.kind}" with no channelKinds entry`);
    }
  }

  const expanded = expandControls(surface, errors);
  const vControl = a.getSchema(RESOLVED_CONTROL_REF)!;
  const controls: ResolvedControl[] = [];
  const byId = new Map<string, ResolvedControl>();
  const bound = new Set<string>();
  const { width: W, height: H } = surface.panel;

  expanded.forEach((c, order) => {
    const where = `control "${c.id}"`;
    if (!vControl(c)) {
      errors.push(...formatAjvErrors(where, vControl.errors));
      return;
    }
    if (byId.has(c.id)) {
      errors.push(`${where}: duplicate id`);
      return;
    }
    const x = c.x!;
    const y = c.y!;
    if (x < 0 || x > W || y < 0 || y > H) {
      errors.push(`${where}: position (${x}, ${y}) mm is outside the ${W} × ${H} mm panel`);
    }

    if (c.bind !== undefined) {
      const p = paths.get(c.bind);
      if (!p) {
        errors.push(`${where}: bind "${c.bind}" is not a path the engine declares`);
      } else {
        bound.add(c.bind);
        const want = BIND_KIND[c.type!];
        if (want && p.kind !== want) {
          errors.push(`${where}: a ${c.type} needs a ${want} param, but "${c.bind}" is ${p.kind}`);
        }
        if (p.kind === 'enum' && c.positions) {
          const got = c.positions
            .map((pos) => pos.value)
            .sort()
            .join(',');
          const exp = [...(p.values ?? [])].sort().join(',');
          if (got !== exp) {
            errors.push(`${where}: positions [${got}] must match engine values [${exp}]`);
          }
          if (typeof c.default === 'string' && !p.values?.includes(c.default)) {
            errors.push(`${where}: default "${c.default}" is not one of its positions`);
          }
        }
      }
    }
    if (c.exclusiveGroup !== undefined && c.mode !== 'toggle') {
      errors.push(`${where}: exclusiveGroup needs mode "toggle"`);
    }
    if (c.range && c.taper?.type === 'exp' && !(c.range.min > 0 && c.range.max > c.range.min)) {
      errors.push(`${where}: exp taper needs 0 < range.min < range.max`);
    }
    if (
      (c.type === 'knob' || c.type === 'fader' || c.type === 'crossfader') &&
      (typeof c.default !== 'number' || c.default < 0 || c.default > 1)
    ) {
      errors.push(`${where}: default must be a normalized position between 0 and 1`);
    }

    const rc = toResolved(c, order, engine);
    controls.push(rc);
    byId.set(rc.id, rc);
  });

  // Orphan paths are only reported once controls are clean, so a broken control
  // doesn't also produce a cascade "no control bound" error for its path.
  if (errors.length === 0) {
    for (const path of paths.keys()) {
      if (!bound.has(path)) errors.push(`engine path "${path}" has no control bound to it`);
    }
  }

  if (errors.length) throw new MixerLoadError(errors);
  return { surface, engine, controls, byId, paths };
}

function toResolved(
  c: ControlFields & { id: string },
  order: number,
  engine: MixerEngine,
): ResolvedControl {
  const base = {
    id: c.id,
    label: c.label ?? c.text ?? '',
    section: c.section ?? '',
    x: c.x!,
    y: c.y!,
    order,
    ...(c.tooltip !== undefined ? { tooltip: c.tooltip } : {}),
    ...(c.name !== undefined ? { name: c.name } : {}),
  };
  switch (c.type) {
    case 'knob':
    case 'fader':
    case 'crossfader': {
      const cont = {
        ...base,
        bind: c.bind!,
        range: c.range!,
        unit: c.unit ?? '',
        default: c.default as number,
        taper: resolveTaper(c.taper!, engine),
        detents: (c.detents ?? []).map((d) => ({ at: d.at, width: d.width ?? 0.03 })),
      };
      return c.type === 'knob'
        ? { ...cont, type: 'knob', sweepDeg: c.sweepDeg!, size: c.size! }
        : { ...cont, type: c.type, length: c.length!, orientation: c.orientation! };
    }
    case 'button':
      return {
        ...base,
        type: 'button',
        bind: c.bind!,
        mode: c.mode!,
        ...(c.exclusiveGroup !== undefined ? { exclusiveGroup: c.exclusiveGroup } : {}),
        default: c.default === true,
        size: c.size!,
        color: c.color ?? 'amber',
      };
    case 'button-group':
    case 'switch':
      return {
        ...base,
        type: c.type,
        bind: c.bind!,
        positions: c.positions!,
        default: String(c.default),
        orientation: c.orientation!,
        size: c.size ?? 8,
      };
    case 'meter':
      return {
        ...base,
        type: 'meter',
        bind: c.bind!,
        segments: c.segments!,
        length: c.length!,
        orientation: c.orientation ?? 'vertical',
      };
    default:
      return { ...base, type: 'label', text: c.text!, size: c.size ?? 3 };
  }
}
