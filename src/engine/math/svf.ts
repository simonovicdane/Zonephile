/**
 * Zavalishin TPT state-variable filter as pure math. No DOM or Web Audio here
 * so Vitest can test it directly, and the worklet can import it. Every function
 * that runs per sample writes into caller-owned objects and never allocates.
 */

export interface SvfCoeffs {
  g: number;
  k: number;
  a1: number;
  a2: number;
  a3: number;
}

export interface SvfState {
  ic1eq: number;
  ic2eq: number;
}

export interface SvfOut {
  lp: number;
  bp: number;
  hp: number;
}

export type SvfMode = 'hpf' | 'bpf' | 'lpf';

/** Index in this list is the numeric mode the processor uses. */
export const SVF_MODES: readonly SvfMode[] = ['hpf', 'bpf', 'lpf'];

export const newSvfCoeffs = (): SvfCoeffs => ({ g: 0, k: 0, a1: 0, a2: 0, a3: 0 });
export const newSvfState = (): SvfState => ({ ic1eq: 0, ic2eq: 0 });
export const newSvfOut = (): SvfOut => ({ lp: 0, bp: 0, hp: 0 });

/** Minimum resonance Q; below this the damping term k = 1/Q blows up. */
const Q_FLOOR = 0.05;

/** Fill `c` for cutoff `fc` (Hz), sample rate `fs` and quality factor `q`. */
export function setSvfCoeffs(
  c: SvfCoeffs,
  fc: number,
  fs: number,
  q: number,
  maxRatio = 0.45,
): void {
  const hi = maxRatio * fs;
  const f = fc < 1 ? 1 : fc > hi ? hi : fc;
  const qq = q < Q_FLOOR ? Q_FLOOR : q;
  const g = Math.tan((Math.PI * f) / fs);
  const k = 1 / qq;
  const a1 = 1 / (1 + g * (g + k));
  const a2 = g * a1;
  c.g = g;
  c.k = k;
  c.a1 = a1;
  c.a2 = a2;
  c.a3 = g * a2;
}

/**
 * Advance one sample. With `saturate`, the ic1eq update uses tanh(v1) so high
 * Q stays bounded; the outputs always use the unsaturated v1/v2.
 */
export function svfTick(
  s: SvfState,
  c: SvfCoeffs,
  x: number,
  saturate: boolean,
  out: SvfOut,
): void {
  const v3 = x - s.ic2eq;
  const v1 = c.a1 * s.ic1eq + c.a2 * v3;
  const v2 = s.ic2eq + c.a2 * s.ic1eq + c.a3 * v3;
  s.ic1eq = 2 * (saturate ? Math.tanh(v1) : v1) - s.ic1eq;
  s.ic2eq = 2 * v2 - s.ic2eq;
  out.lp = v2;
  out.bp = v1;
  out.hp = x - c.k * v1 - v2;
}

/** Knob position 0..1 → cutoff in Hz, exponential. */
export function cutoffFromKnob(x: number, minHz = 20, maxHz = 20000): number {
  const n = x < 0 ? 0 : x > 1 ? 1 : x;
  return minHz * Math.pow(maxHz / minHz, n);
}

/** Resonance knob 0..1 → Q, exponential between qMin and qMax. */
export function qFromResonance(r: number, qMin: number, qMax: number): number {
  const n = r < 0 ? 0 : r > 1 ? 1 : r;
  return qMin * Math.pow(qMax / qMin, n);
}
