/**
 * Drill prompt text, built only from mixer data: "<section> · <name>", where the
 * name falls back to the panel label in title case.
 */
import type { ResolvedControl } from '../schema/types';

const titleCase = (s: string): string =>
  s
    .toLowerCase()
    .split(/(\s+|\/)/)
    .map((w) => (w.length ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join('');

export function promptText(c: ResolvedControl): string {
  const name = c.name ?? titleCase(c.label);
  return c.section ? `${c.section} · ${name}` : name;
}

/** Controls a Locate drill can ask for: anything the user can touch. */
export function drillableIds(controls: readonly ResolvedControl[]): string[] {
  return controls.filter((c) => c.type !== 'meter' && c.type !== 'label').map((c) => c.id);
}
