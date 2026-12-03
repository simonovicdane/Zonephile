/**
 * Master section: channel sum → master level → tanh soft clip (oversampled
 * WaveShaper) → output, with a stereo pair of peak meters.
 */
import type { MixerEngine } from '../schema/generated';
import { makeTanhCurve } from './math/softclip';
import { PeakMeter } from './peak-meter';

const CURVE_SIZE = 4097;

export class MasterSection {
  /** Channel strips connect here. */
  readonly sum: GainNode;
  readonly level: GainNode;
  /** Post-clip programme signal. */
  readonly output: GainNode;
  readonly meters: readonly [PeakMeter, PeakMeter];

  constructor(ctx: BaseAudioContext, engine: MixerEngine) {
    const headroom = engine.master.softClipHeadroom.value as number;
    this.sum = new GainNode(ctx);
    this.level = new GainNode(ctx);
    const pre = new GainNode(ctx, { gain: 1 / headroom });
    const shaper = new WaveShaperNode(ctx, {
      curve: makeTanhCurve(CURVE_SIZE, headroom),
      oversample: engine.master.oversample === 'none' ? 'none' : engine.master.oversample,
    });
    this.output = new GainNode(ctx);
    this.sum.connect(this.level).connect(pre).connect(shaper).connect(this.output);

    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    this.output.connect(split);
    this.meters = [new PeakMeter(ctx, engine), new PeakMeter(ctx, engine)];
    split.connect(this.meters[0].node, 0);
    split.connect(this.meters[1].node, 1);
  }

  meter(side: 0 | 1): number {
    return this.meters[side].read();
  }
}
