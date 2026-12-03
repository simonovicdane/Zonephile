/**
 * One channel strip, built in the order engine.json's signalOrder gives:
 *   input → trim → isolator → [vcf insert] → channel fader → crossfader assign → (master sum)
 * Cue and FX-send taps hang off the stage named in engine.taps.
 */
import type { MixerEngine } from '../schema/generated';
import { Isolator } from './isolator';

export type Stage = 'trim' | 'isolator' | 'vcf' | 'channelFader' | 'crossfaderAssign' | 'masterSum';

export class ChannelStrip {
  /** Sources connect here. */
  readonly input: GainNode;
  readonly trim: GainNode;
  readonly isolator: Isolator;
  /** Insert point for the shared filter (M4). Passes dry until then. */
  readonly vcfInsert: GainNode;
  readonly fader: GainNode;
  readonly xfAssign: GainNode;
  /** Pre-fader cue tap (to the cue bus in M4). */
  readonly cueTap: GainNode;
  /** FX send tap; its gain is the send level. */
  readonly fxSend: GainNode;
  /** Connect this to the master sum. */
  readonly output: AudioNode;

  constructor(
    ctx: BaseAudioContext,
    readonly id: string,
    engine: MixerEngine,
  ) {
    this.input = new GainNode(ctx);
    this.trim = new GainNode(ctx);
    this.isolator = new Isolator(
      ctx,
      engine.isolator.crossoversHz.value as [number, number],
      engine.isolator.crossoverOrder.value as number,
    );
    this.vcfInsert = new GainNode(ctx);
    this.fader = new GainNode(ctx);
    this.xfAssign = new GainNode(ctx);
    this.cueTap = new GainNode(ctx);
    this.fxSend = new GainNode(ctx, { gain: 0 });

    const stageIO: Record<Exclude<Stage, 'masterSum'>, { in: AudioNode; out: AudioNode }> = {
      trim: { in: this.trim, out: this.trim },
      isolator: { in: this.isolator.input, out: this.isolator.output },
      vcf: { in: this.vcfInsert, out: this.vcfInsert },
      channelFader: { in: this.fader, out: this.fader },
      crossfaderAssign: { in: this.xfAssign, out: this.xfAssign },
    };

    const order = (engine.signalOrder.value as Stage[]).filter(
      (s): s is Exclude<Stage, 'masterSum'> => s !== 'masterSum',
    );
    const cueAfter = engine.taps.cue.value as Stage;
    const fxAfter = engine.taps.fxSend.value as Stage;

    let prev: AudioNode = this.input;
    for (const s of order) {
      const io = stageIO[s];
      prev.connect(io.in);
      prev = io.out;
      if (s === cueAfter) prev.connect(this.cueTap);
      if (s === fxAfter) prev.connect(this.fxSend);
    }
    this.output = prev;
  }
}
