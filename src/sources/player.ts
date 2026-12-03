import { generate, TEST_SIGNALS, type TestSignal } from './signals';

export type PlayerState = {
  name: string | null;
  kind: 'file' | 'signal' | null;
  playing: boolean;
  loop: boolean;
  pitch: number;
  duration: number;
};

const SMOOTH_TAU = 0.01;
const PITCH_LIMIT = 8;

/** Single-channel transport around AudioBufferSourceNode (one new node per play). */
export class ChannelPlayer {
  private readonly ctx: BaseAudioContext;
  private readonly gain: GainNode;
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  /** Buffer position (seconds) at `startedAt`, or the paused position. */
  private position = 0;
  private startedAt = 0;
  private state: PlayerState = {
    name: null,
    kind: null,
    playing: false,
    loop: false,
    pitch: 0,
    duration: 0,
  };
  private readonly listeners = new Set<() => void>();

  constructor(ctx: BaseAudioContext, output: AudioNode) {
    this.ctx = ctx;
    this.gain = ctx.createGain();
    this.gain.gain.value = 1;
    this.gain.connect(output);
  }

  getState = (): PlayerState => this.state;

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  async loadFile(file: File): Promise<void> {
    const data = await file.arrayBuffer();
    const buf = await this.ctx.decodeAudioData(data);
    this.setBuffer(buf, file.name, 'file', false);
  }

  loadTestSignal(sig: TestSignal): void {
    const data = generate(sig, this.ctx.sampleRate);
    const buf = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
    buf.getChannelData(0).set(data);
    const label = TEST_SIGNALS.find((t) => t.id === sig)?.label ?? sig;
    this.setBuffer(buf, label, 'signal', true);
  }

  play(): void {
    const buf = this.buffer;
    if (!buf || this.source) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = this.state.loop;
    src.playbackRate.value = this.rate();
    src.connect(this.gain);
    src.onended = () => {
      if (this.source !== src) return;
      src.disconnect();
      this.source = null;
      this.position = 0;
      this.update({ playing: false });
    };
    const offset = this.position >= buf.duration ? 0 : this.position;
    this.position = offset;
    this.startedAt = this.ctx.currentTime;
    this.source = src;
    src.start(0, offset);
    this.update({ playing: true });
  }

  pause(): void {
    if (!this.source) return;
    this.position = this.currentPosition();
    this.stopSource();
    this.update({ playing: false });
  }

  cueToStart(): void {
    const wasPlaying = this.source !== null;
    this.stopSource();
    this.position = 0;
    if (wasPlaying) this.play();
    else this.update({});
  }

  setLoop(on: boolean): void {
    if (this.source) this.source.loop = on;
    this.update({ loop: on });
  }

  setPitch(percent: number): void {
    const p = Math.min(PITCH_LIMIT, Math.max(-PITCH_LIMIT, percent));
    if (this.source) {
      // Fold elapsed time at the old rate into the position before changing rate.
      this.position = this.currentPosition();
      this.startedAt = this.ctx.currentTime;
    }
    this.state = { ...this.state, pitch: p };
    if (this.source) {
      this.source.playbackRate.setTargetAtTime(this.rate(), this.ctx.currentTime, SMOOTH_TAU);
    }
    this.emit();
  }

  dispose(): void {
    this.stopSource();
    this.gain.disconnect();
    this.buffer = null;
    this.listeners.clear();
  }

  private rate(): number {
    return 1 + this.state.pitch / 100;
  }

  private currentPosition(): number {
    const dur = this.buffer?.duration ?? 0;
    if (!this.source || dur <= 0) return this.position;
    const pos = this.position + (this.ctx.currentTime - this.startedAt) * this.rate();
    if (this.state.loop) return pos % dur;
    return Math.min(pos, dur);
  }

  private stopSource(): void {
    const src = this.source;
    if (!src) return;
    this.source = null;
    src.onended = null;
    try {
      src.stop();
    } catch {
      // already stopped
    }
    src.disconnect();
  }

  private setBuffer(buf: AudioBuffer, name: string, kind: 'file' | 'signal', loop: boolean): void {
    this.stopSource();
    this.buffer = buf;
    this.position = 0;
    this.update({ name, kind, loop, playing: false, duration: buf.duration });
  }

  private update(patch: Partial<PlayerState>): void {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  private emit(): void {
    for (const cb of [...this.listeners]) cb();
  }
}
