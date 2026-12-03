/**
 * Shared voltage-controlled-filter worklet. Bundled separately by Vite, so it
 * may import pure math but nothing from the DOM. Nothing inside process()
 * allocates: all state is built in the constructor.
 */
import { newSvfCoeffs, newSvfOut, newSvfState, setSvfCoeffs, svfTick } from '../math/svf';
import type { SvfOut } from '../math/svf';

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: unknown);
}
interface AudioParamDescriptor {
  name: string;
  defaultValue?: number;
  minValue?: number;
  maxValue?: number;
  automationRate?: 'a-rate' | 'k-rate';
}

interface VcfOptions {
  softSwitchMs?: number;
  maxCutoffRatio?: number;
}

const EMPTY = new Float32Array(0);

/** Pick one of the three filter outputs by numeric mode (0 hpf, 1 bpf, 2 lpf). */
function pick(o: SvfOut, mode: number): number {
  return mode === 0 ? o.hp : mode === 1 ? o.bp : o.lp;
}

class VcfProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors(): AudioParamDescriptor[] {
    return [
      {
        name: 'cutoff',
        defaultValue: 1000,
        minValue: 10,
        maxValue: 24000,
        automationRate: 'a-rate',
      },
      { name: 'q', defaultValue: 0.7071, minValue: 0.05, maxValue: 40, automationRate: 'k-rate' },
      { name: 'mode', defaultValue: 2, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
      { name: 'saturate', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  private readonly coeffs = newSvfCoeffs();
  private readonly stateL = newSvfState();
  private readonly stateR = newSvfState();
  private readonly outL = newSvfOut();
  private readonly outR = newSvfOut();
  private readonly fadeLen: number;
  private readonly maxRatio: number;
  private fromMode = 2;
  private toMode = 2;
  private fadePos = 0;
  private fading = false;

  constructor(options?: unknown) {
    super(options);
    const po = (options as { processorOptions?: VcfOptions } | undefined)?.processorOptions;
    const ms = po?.softSwitchMs ?? 10;
    this.fadeLen = Math.max(0, Math.round((ms * sampleRate) / 1000));
    this.maxRatio = po?.maxCutoffRatio ?? 0.45;
  }

  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>,
  ): boolean {
    const output = outputs[0];
    if (!output) return true;
    const dstL = output[0];
    if (!dstL) return true;
    const dstR = output[1];
    const n = dstL.length;

    const input = inputs[0];
    const srcL = input ? input[0] : undefined;
    if (!srcL || srcL.length === 0) {
      dstL.fill(0);
      if (dstR) dstR.fill(0);
      return true;
    }
    const srcR = input?.[1] ?? srcL;

    const cutoff = parameters['cutoff'] ?? EMPTY;
    const cutoffPerSample = cutoff.length > 1;
    const fc0 = cutoff[0] ?? 1000;
    const q = parameters['q']?.[0] ?? 0.7071;
    const target = Math.round(parameters['mode']?.[0] ?? 2);
    const saturate = (parameters['saturate']?.[0] ?? 1) >= 0.5;

    if (target !== this.toMode) {
      this.fromMode = this.toMode;
      this.toMode = target;
      this.fadePos = 0;
      this.fading = this.fadeLen > 0;
    }

    const c = this.coeffs;
    if (!cutoffPerSample) setSvfCoeffs(c, fc0, sampleRate, q, this.maxRatio);

    for (let i = 0; i < n; i++) {
      if (cutoffPerSample) setSvfCoeffs(c, cutoff[i] ?? fc0, sampleRate, q, this.maxRatio);
      svfTick(this.stateL, c, srcL[i] ?? 0, saturate, this.outL);
      svfTick(this.stateR, c, srcR[i] ?? 0, saturate, this.outR);

      let yL: number;
      let yR: number;
      if (this.fading) {
        const t = this.fadePos / this.fadeLen;
        yL = pick(this.outL, this.fromMode) * (1 - t) + pick(this.outL, this.toMode) * t;
        yR = pick(this.outR, this.fromMode) * (1 - t) + pick(this.outR, this.toMode) * t;
        this.fadePos++;
        if (this.fadePos >= this.fadeLen) {
          this.fading = false;
          this.fromMode = this.toMode;
        }
      } else {
        yL = pick(this.outL, this.toMode);
        yR = pick(this.outR, this.toMode);
      }
      dstL[i] = yL;
      if (dstR) dstR[i] = yR;
    }
    return true;
  }
}

registerProcessor('zonephile-vcf', VcfProcessor);
