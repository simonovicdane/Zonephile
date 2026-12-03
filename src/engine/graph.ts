/**
 * Builds the whole audio graph from a resolved mixer and maps engine paths to
 * audio params. The engine knows a fixed vocabulary of relative path names
 * (trim, eq.hi, fader, xfAssign, xf.position, master.level, ...); which
 * channels exist, their kinds, frequencies, tapers and curves all come from JSON.
 */
import type { ResolvedMixer } from '../schema/types';
import type { ControlValue, EngValue } from '../state/values';
import { ChannelStrip } from './channel';
import { MasterSection } from './master';
import { crossfaderGains, type CrossfaderLaw } from './math/crossfader';
import { dbToGain } from './math/taper';
import { smoothParam } from './smooth';

export type OutputMode = 'master' | 'headphones';

type Assign = 'x' | 'off' | 'y';

export class MixerAudioEngine {
  readonly channels: ReadonlyMap<string, ChannelStrip>;
  readonly master: MasterSection;
  private readonly out: GainNode;
  private readonly tauDefault: number;
  private readonly tauFast: number;
  private readonly killGain: number;
  private readonly curves: Readonly<Record<string, { law: CrossfaderLaw; cut?: number }>>;

  // Crossfader state, recomputed into each strip's xfAssign gain.
  private xfPos = 0.5;
  private xfCurve = '';
  private readonly assign = new Map<string, Assign>();
  /** Values the engine holds for paths it doesn't drive yet (filter, cue: M4). */
  readonly held = new Map<string, EngValue>();
  outputMode: OutputMode = 'master';

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly mixer: ResolvedMixer,
    destination: AudioNode = ctx.destination,
  ) {
    const e = mixer.engine;
    this.tauDefault = (e.smoothing.defaultTauMs.value as number) / 1000;
    this.tauFast = (e.smoothing.fastTauMs.value as number) / 1000;
    this.killGain = e.isolator.killGain.value as number;
    this.curves = e.crossfader.curves as Record<string, { law: CrossfaderLaw; cut?: number }>;
    this.xfCurve = Object.keys(this.curves)[0] ?? '';

    this.master = new MasterSection(ctx, e);
    const channels = new Map<string, ChannelStrip>();
    for (const ch of e.channels) {
      const strip = new ChannelStrip(ctx, ch.id, e);
      strip.output.connect(this.master.sum);
      channels.set(ch.id, strip);
    }
    this.channels = channels;

    this.out = new GainNode(ctx);
    this.master.output.connect(this.out).connect(destination);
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

  /** Set an engine path from its engineering value (dB, %, enum string, bool). */
  setParam(path: string, value: EngValue, immediate = false): void {
    const decl = this.mixer.paths.get(path);
    if (!decl || decl.kind === 'meter') return;
    const tau = this.tau(path);
    const num = typeof value === 'number' ? value : 0;
    const dbGain = (db: number) => dbToGain(db);

    if (decl.channel) {
      const strip = this.channels.get(decl.channel)!;
      const rel = path.slice(decl.channel.length + 1);
      switch (rel) {
        case 'trim':
          return smoothParam(this.ctx, strip.trim.gain, dbGain(num), tau, immediate);
        case 'eq.hi':
        case 'eq.mid':
        case 'eq.lo': {
          const g = num === -Infinity ? this.killGain : dbGain(num);
          return strip.isolator.setBandGain(rel.slice(3) as 'hi' | 'mid' | 'lo', g, tau, immediate);
        }
        case 'fader':
        case 'level':
          return smoothParam(this.ctx, strip.fader.gain, dbGain(num), tau, immediate);
        case 'fxSend':
          return smoothParam(this.ctx, strip.fxSend.gain, num / 100, tau, immediate);
        case 'xfAssign':
          this.assign.set(decl.channel, value as Assign);
          return this.updateCrossfader(immediate);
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
        return smoothParam(this.ctx, this.master.level.gain, dbGain(num), tau, immediate);
      default:
        this.held.set(path, value);
    }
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

  /** Apply a control's value (by control id) through its bind path. */
  applyControl(controlId: string, value: EngValue, immediate = false): void {
    const c = this.mixer.byId.get(controlId);
    if (c && 'bind' in c) this.setParam(c.bind, value, immediate);
  }

  /** Apply every control value, e.g. on start-up. */
  applyAll(values: Readonly<Record<string, ControlValue>>, immediate = true): void {
    for (const [id, v] of Object.entries(values)) this.applyControl(id, v.value, immediate);
  }

  /** Until the cue system exists (M4), both modes play the master. */
  setOutputMode(mode: OutputMode): void {
    this.outputMode = mode;
  }

  /** Meter readings by engine path. */
  readMeter(path: string): number | null {
    if (path === 'master.meterL') return this.master.meter(0);
    if (path === 'master.meterR') return this.master.meter(1);
    return null;
  }
}
