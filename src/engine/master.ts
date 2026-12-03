/**
 * Master section: channel sum → master level → tanh soft clip (oversampled
 * WaveShaper) → output, with a stereo pair of analysers for the meters.
 */
import type { MixerEngine } from '../schema/generated';
import { peakAbs, peakToMeterNorm } from './math/meter';
import { makeTanhCurve } from './math/softclip';

const CURVE_SIZE = 4097;

export class MasterSection {
  /** Channel strips connect here. */
  readonly sum: GainNode;
  readonly level: GainNode;
  /** Post-clip programme signal. */
  readonly output: GainNode;
  private readonly analysers: [AnalyserNode, AnalyserNode];
  private readonly buf: Float32Array<ArrayBuffer>;
  private readonly zeroDbfs: number;
  private readonly rangeDb: readonly [number, number];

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
    const mk = () => new AnalyserNode(ctx, { fftSize: 2048, smoothingTimeConstant: 0 });
    this.analysers = [mk(), mk()];
    split.connect(this.analysers[0], 0);
    split.connect(this.analysers[1], 1);

    this.buf = new Float32Array(2048);
    this.zeroDbfs = engine.meters.zeroDbfs.value as number;
    this.rangeDb = engine.meters.rangeDb.value as [number, number];
  }

  /** Meter position 0..1 for side 0 (L) or 1 (R). Reuses one buffer; no allocation. */
  meter(side: 0 | 1): number {
    this.analysers[side].getFloatTimeDomainData(this.buf);
    return peakToMeterNorm(peakAbs(this.buf), this.zeroDbfs, this.rangeDb);
  }
}
