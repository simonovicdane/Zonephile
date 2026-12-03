/** An analyser plus the meter mapping from engine.json. Reading allocates nothing. */
import type { MixerEngine } from '../schema/generated';
import { peakAbs, peakToMeterNorm } from './math/meter';

export class PeakMeter {
  readonly node: AnalyserNode;
  private readonly buf = new Float32Array(2048);
  private readonly zeroDbfs: number;
  private readonly rangeDb: readonly [number, number];

  constructor(ctx: BaseAudioContext, engine: MixerEngine) {
    this.node = new AnalyserNode(ctx, { fftSize: 2048, smoothingTimeConstant: 0 });
    this.zeroDbfs = engine.meters.zeroDbfs.value as number;
    this.rangeDb = engine.meters.rangeDb.value as [number, number];
  }

  read(): number {
    this.node.getFloatTimeDomainData(this.buf);
    return peakToMeterNorm(peakAbs(this.buf), this.zeroDbfs, this.rangeDb);
  }
}
