/**
 * Builds the whole audio graph from a resolved mixer and maps engine paths to
 * audio params. The engine knows a fixed vocabulary of relative path names
 * (trim, eq.hi, fader, xfAssign, vcfSelect, cue, xf.position, vcf.cutoff,
 * master.level, cue.mix, ...); which channels exist, their kinds, frequencies,
 * tapers, curves and ranges all come from JSON.
 */
import type { ResolvedMixer } from '../schema/types';
import type { ControlValue, EngValue } from '../state/values';
import { ChannelStrip } from './channel';
import { CueSection } from './cue';
import { MasterSection } from './master';
import { crossfaderGains, type CrossfaderLaw } from './math/crossfader';
import { qFromResonance, SVF_MODES, type SvfMode } from './math/svf';
import { dbToGain } from './math/taper';
import { PeakMeter } from './peak-meter';
import { smoothParam } from './smooth';
import vcfProcessorUrl from './vcf/vcf-processor.ts?worker&url';

export type OutputMode = 'master' | 'headphones';

type Assign = 'x' | 'off' | 'y';

const loadedWorklets = new WeakSet<BaseAudioContext>();

export class MixerAudioEngine {
  readonly channels: ReadonlyMap<string, ChannelStrip>;
  readonly master: MasterSection;
  readonly cue: CueSection;
  readonly vcf: AudioWorkletNode;
  /** FX send bus: metered, no effect processing; its return is muted. */
  readonly fxBus: GainNode;
  private readonly fxMeter: PeakMeter;
  private readonly masterOut: GainNode;
  private readonly phonesOut: GainNode;
  private readonly tauDefault: number;
  private readonly tauFast: number;
  private readonly killGain: number;
  private readonly qRange: readonly [number, number];
  private readonly curves: Readonly<Record<string, { law: CrossfaderLaw; cut?: number }>>;

  private xfPos = 0.5;
  private xfCurve = '';
  private readonly assign = new Map<string, Assign>();
  private readonly vcfSelected = new Set<string>();
  /** Values the engine stores but doesn't route to audio. */
  readonly held = new Map<string, EngValue>();
  outputMode: OutputMode = 'master';

  /** Loads the filter worklet (once per context), then builds the graph. */
  static async create(
    ctx: BaseAudioContext,
    mixer: ResolvedMixer,
    destination: AudioNode = ctx.destination,
  ): Promise<MixerAudioEngine> {
    if (!loadedWorklets.has(ctx)) {
      await ctx.audioWorklet.addModule(vcfProcessorUrl);
      loadedWorklets.add(ctx);
    }
    return new MixerAudioEngine(ctx, mixer, destination);
  }

  private constructor(
    private readonly ctx: BaseAudioContext,
    private readonly mixer: ResolvedMixer,
    destination: AudioNode,
  ) {
    const e = mixer.engine;
    this.tauDefault = (e.smoothing.defaultTauMs.value as number) / 1000;
    this.tauFast = (e.smoothing.fastTauMs.value as number) / 1000;
    this.killGain = e.isolator.killGain.value as number;
    this.qRange = e.vcf.qRange.value as [number, number];
    this.curves = e.crossfader.curves as Record<string, { law: CrossfaderLaw; cut?: number }>;
    this.xfCurve = Object.keys(this.curves)[0] ?? '';

    this.master = new MasterSection(ctx, e);
    this.cue = new CueSection(ctx, this.master.output);
    this.fxBus = new GainNode(ctx);
    this.fxMeter = new PeakMeter(ctx, e);
    this.fxBus.connect(this.fxMeter.node);
    const fxReturn = new GainNode(ctx, { gain: 0 }); // muted in this prototype
    this.fxBus.connect(fxReturn).connect(this.master.sum);

    const defaultMode = SVF_MODES.indexOf(e.vcf.defaultMode.value as SvfMode);
    this.vcf = new AudioWorkletNode(ctx, 'zonephile-vcf', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: {
        softSwitchMs: e.vcf.softSwitchMs.value as number,
        maxCutoffRatio: e.vcf.cutoffMaxFsRatio.value as number,
      },
      parameterData: { mode: defaultMode < 0 ? 2 : defaultMode },
    });

    const channels = new Map<string, ChannelStrip>();
    for (const ch of e.channels) {
      const strip = new ChannelStrip(ctx, ch.id, e);
      strip.output.connect(this.master.sum);
      strip.cueTap.connect(this.cue.bus);
      strip.fxSend.connect(this.fxBus);
      strip.vcfSend.connect(this.vcf);
      this.vcf.connect(strip.vcfReturn);
      channels.set(ch.id, strip);
    }
    this.channels = channels;

    this.masterOut = new GainNode(ctx, { gain: 1 });
    this.phonesOut = new GainNode(ctx, { gain: 0 });
    this.master.output.connect(this.masterOut).connect(destination);
    this.cue.output.connect(this.phonesOut).connect(destination);
  }

  /** Where a source for this channel connects. */
  channelInput(channelId: string): AudioNode {
    const s = this.channels.get(channelId);
    if (!s) throw new Error(`No channel "${channelId}"`);
    return s.input;
  }

  private tau(path: string): number {
    return this.mixer.paths.get(path)?.smoothing === 'fast' ? this.tauFast : this.tauDefault;
  }

  /** Set an engine path from its engineering value (dB, Hz, %, enum string, bool). */
  setParam(path: string, value: EngValue, immediate = false): void {
    const decl = this.mixer.paths.get(path);
    if (!decl || decl.kind === 'meter') return;
    const tau = this.tau(path);
    const num = typeof value === 'number' ? value : 0;
    const on = value === true;

    if (decl.channel) {
      const strip = this.channels.get(decl.channel)!;
      const rel = path.slice(decl.channel.length + 1);
      switch (rel) {
        case 'trim':
          return smoothParam(this.ctx, strip.trim.gain, dbToGain(num), tau, immediate);
        case 'eq.hi':
        case 'eq.mid':
        case 'eq.lo': {
          const g = num === -Infinity ? this.killGain : dbToGain(num);
          return strip.isolator.setBandGain(rel.slice(3) as 'hi' | 'mid' | 'lo', g, tau, immediate);
        }
        case 'fader':
        case 'level':
          return smoothParam(this.ctx, strip.fader.gain, dbToGain(num), tau, immediate);
        case 'fxSend':
          return smoothParam(this.ctx, strip.fxSend.gain, num / 100, tau, immediate);
        case 'cue':
          return smoothParam(this.ctx, strip.cueTap.gain, on ? 1 : 0, tau, immediate);
        case 'xfAssign':
          this.assign.set(decl.channel, value as Assign);
          return this.updateCrossfader(immediate);
        case 'vcfSelect':
          if (on) this.vcfSelected.add(decl.channel);
          else this.vcfSelected.delete(decl.channel);
          return this.updateVcfRouting(immediate);
        default:
          this.held.set(path, value);
          return;
      }
    }

    switch (path) {
      case 'xf.position':
        this.xfPos = num / 100;
        return this.updateCrossfader(immediate);
      case 'xf.curve':
        this.xfCurve = String(value);
        return this.updateCrossfader(immediate);
      case 'master.level':
        return smoothParam(this.ctx, this.master.level.gain, dbToGain(num), tau, immediate);
      case 'vcf.cutoff':
        return smoothParam(this.ctx, this.param('cutoff'), num, tau, immediate);
      case 'vcf.resonance': {
        const [qMin, qMax] = this.qRange;
        return smoothParam(
          this.ctx,
          this.param('q'),
          qFromResonance(num / 100, qMin, qMax),
          tau,
          immediate,
        );
      }
      case 'vcf.mode': {
        // Discrete: scheduled jump; the processor itself crossfades modes over softSwitchMs.
        const i = SVF_MODES.indexOf(value as SvfMode);
        if (i >= 0) smoothParam(this.ctx, this.param('mode'), i, tau, true);
        return;
      }
      case 'cue.mix':
        return this.cue.setMix(num / 100, tau, immediate);
      case 'cue.level':
        return this.cue.setLevel(dbToGain(num), tau, immediate);
      case 'cue.split':
        return this.cue.setSplit(on, tau, immediate);
      default:
        this.held.set(path, value);
    }
  }

  private param(name: string): AudioParam {
    const p = this.vcf.parameters.get(name);
    if (!p) throw new Error(`VCF has no param ${name}`);
    return p;
  }

  private updateCrossfader(immediate: boolean): void {
    const curve = this.curves[this.xfCurve];
    const g = curve ? crossfaderGains(curve.law, this.xfPos, curve.cut) : { x: 1, y: 1 };
    for (const [id, strip] of this.channels) {
      const a = this.assign.get(id) ?? 'off';
      const gain = a === 'x' ? g.x : a === 'y' ? g.y : 1;
      smoothParam(this.ctx, strip.xfAssign.gain, gain, this.tauFast, immediate);
    }
  }

  /** The filter sits in exactly one selected channel; switching crossfades. */
  private updateVcfRouting(immediate: boolean): void {
    // Exclusivity is a surface rule; if several are lit, the last selected wins.
    const selected = [...this.vcfSelected].at(-1) ?? null;
    for (const [id, strip] of this.channels) {
      const wet = id === selected ? 1 : 0;
      smoothParam(this.ctx, strip.vcfDry.gain, 1 - wet, this.tauFast, immediate);
      smoothParam(this.ctx, strip.vcfSend.gain, wet, this.tauFast, immediate);
      smoothParam(this.ctx, strip.vcfReturn.gain, wet, this.tauFast, immediate);
    }
  }

  /** Apply a control's value (by control id) through its bind path. */
  applyControl(controlId: string, value: EngValue, immediate = false): void {
    const c = this.mixer.byId.get(controlId);
    if (c && 'bind' in c) this.setParam(c.bind, value, immediate);
  }

  /** Apply every control value, e.g. on start-up. */
  applyAll(values: Readonly<Record<string, ControlValue>>, immediate = true): void {
    for (const [id, v] of Object.entries(values)) this.applyControl(id, v.value, immediate);
  }

  /** Master: speakers hear the programme. Headphones: you hear the cue system. */
  setOutputMode(mode: OutputMode, immediate = false): void {
    this.outputMode = mode;
    const phones = mode === 'headphones' ? 1 : 0;
    smoothParam(this.ctx, this.masterOut.gain, 1 - phones, this.tauDefault, immediate);
    smoothParam(this.ctx, this.phonesOut.gain, phones, this.tauDefault, immediate);
  }

  /** Meter readings by engine path. */
  readMeter(path: string): number | null {
    if (path === 'master.meterL') return this.master.meter(0);
    if (path === 'master.meterR') return this.master.meter(1);
    if (path === 'fx.sendMeter') return this.fxMeter.read();
    return null;
  }
}
