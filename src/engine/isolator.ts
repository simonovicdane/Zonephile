/**
 * 3-band isolator: Linkwitz-Riley crossovers built from native biquads.
 *
 *   low  = LP(f1) → AP(f2)        (all-pass keeps the low band in phase with mid+high)
 *   mid  = HP(f1) → LP(f2)
 *   high = HP(f1) → HP(f2)
 *
 * LP_LR + HP_LR at one frequency sums to an all-pass, so the three bands at unity
 * sum to a flat (all-pass) response. Each band ends in a GainNode for its knob.
 */
import { linkwitzRileyAllpassQs, linkwitzRileySections } from './math/butterworth';
import { smoothParam } from './smooth';

export type Band = 'lo' | 'mid' | 'hi';

/** Web Audio's lowpass/highpass Q is in dB; allpass Q is linear. */
const qToDb = (q: number): number => 20 * Math.log10(q);

function chain(
  ctx: BaseAudioContext,
  from: AudioNode,
  type: BiquadFilterType,
  freq: number,
  qs: readonly number[],
): AudioNode {
  let prev = from;
  for (const q of qs) {
    const f = new BiquadFilterNode(ctx, {
      type,
      frequency: freq,
      Q: type === 'allpass' ? q : qToDb(q),
    });
    prev.connect(f);
    prev = f;
  }
  return prev;
}

export class Isolator {
  readonly input: GainNode;
  readonly output: GainNode;
  readonly bands: Readonly<Record<Band, GainNode>>;

  constructor(
    private readonly ctx: BaseAudioContext,
    crossoversHz: readonly [number, number],
    lrOrder: number,
  ) {
    const [f1, f2] = crossoversHz;
    const sections = linkwitzRileySections(lrOrder);
    const allpass = linkwitzRileyAllpassQs(lrOrder);

    this.input = new GainNode(ctx);
    this.output = new GainNode(ctx);
    const lo = new GainNode(ctx);
    const mid = new GainNode(ctx);
    const hi = new GainNode(ctx);

    const loPath = chain(
      ctx,
      chain(ctx, this.input, 'lowpass', f1, sections),
      'allpass',
      f2,
      allpass,
    );
    loPath.connect(lo);
    const hp1 = chain(ctx, this.input, 'highpass', f1, sections);
    chain(ctx, hp1, 'lowpass', f2, sections).connect(mid);
    chain(ctx, hp1, 'highpass', f2, sections).connect(hi);

    lo.connect(this.output);
    mid.connect(this.output);
    hi.connect(this.output);
    this.bands = { lo, mid, hi };
  }

  setBandGain(band: Band, gain: number, tauS: number, immediate = false): void {
    smoothParam(this.ctx, this.bands[band].gain, gain, tauS, immediate);
  }
}
