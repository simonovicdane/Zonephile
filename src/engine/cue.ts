/**
 * Headphone (cue) system.
 *   cue bus = Σ channel cue taps (pre-fader)
 *   normal: phones = cue·(1 − m) + master·m           (m = cue/mix knob, 0 = cue only)
 *   split:  phones L = mono cue bus, R = mono master
 *   phones → cue level → output
 * Normal and split paths are both built; their gains crossfade when Split changes.
 */
import { smoothParam } from './smooth';

export class CueSection {
  readonly bus: GainNode;
  readonly output: GainNode;
  private readonly cueAmt: GainNode;
  private readonly masterAmt: GainNode;
  private readonly normal: GainNode;
  private readonly split: GainNode;
  private readonly level: GainNode;
  private mix = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    master: AudioNode,
  ) {
    this.bus = new GainNode(ctx);
    this.cueAmt = new GainNode(ctx, { gain: 1 });
    this.masterAmt = new GainNode(ctx, { gain: 0 });
    this.normal = new GainNode(ctx, { gain: 1 });
    this.split = new GainNode(ctx, { gain: 0 });
    this.level = new GainNode(ctx);
    this.output = new GainNode(ctx);

    // Normal (stereo blend).
    this.bus.connect(this.cueAmt).connect(this.normal);
    master.connect(this.masterAmt).connect(this.normal);

    // Split: mono cue → left, mono master → right.
    const mono = () =>
      new GainNode(ctx, {
        channelCount: 1,
        channelCountMode: 'explicit',
        channelInterpretation: 'speakers',
      });
    const cueMono = mono();
    const masterMono = mono();
    const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
    this.bus.connect(cueMono).connect(merge, 0, 0);
    master.connect(masterMono).connect(merge, 0, 1);
    merge.connect(this.split);

    this.normal.connect(this.level);
    this.split.connect(this.level);
    this.level.connect(this.output);
  }

  /** 0 = cue only, 1 = master only. */
  setMix(m: number, tau: number, immediate = false): void {
    this.mix = Math.min(1, Math.max(0, m));
    smoothParam(this.ctx, this.cueAmt.gain, 1 - this.mix, tau, immediate);
    smoothParam(this.ctx, this.masterAmt.gain, this.mix, tau, immediate);
  }

  setSplit(on: boolean, tau: number, immediate = false): void {
    smoothParam(this.ctx, this.normal.gain, on ? 0 : 1, tau, immediate);
    smoothParam(this.ctx, this.split.gain, on ? 1 : 0, tau, immediate);
  }

  setLevel(gain: number, tau: number, immediate = false): void {
    smoothParam(this.ctx, this.level.gain, gain, tau, immediate);
  }
}
