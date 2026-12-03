/**
 * Pure, deterministic test-signal generators (mono Float32Array).
 * No DOM or Web Audio here so Vitest can test them directly.
 */

export type TestSignal = 'pink' | 'sine1k' | 'sweep' | 'click120';

export const TEST_SIGNALS: readonly { id: TestSignal; label: string }[] = [
  { id: 'pink', label: 'Pink noise' },
  { id: 'sine1k', label: '1 kHz sine' },
  { id: 'sweep', label: 'Sweep 20 Hz–20 kHz' },
  { id: 'click120', label: 'Click 120 BPM' },
];

const TWO_PI = Math.PI * 2;

/** Pink noise (Paul Kellett's refined filter) on seeded-LCG white noise, peak 0.5. */
export function pinkNoise(sampleRate: number, seconds = 4, seed = 1): Float32Array {
  const n = Math.max(1, Math.round(sampleRate * seconds));
  const out = new Float32Array(n);
  let state = seed >>> 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const w = (state / 4294967296) * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    const v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
    out[i] = v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  if (peak > 0) {
    const k = 0.5 / peak;
    for (let i = 0; i < n; i++) out[i] = (out[i] ?? 0) * k;
  }
  return out;
}

/** Sine with a whole number of cycles in the buffer, so it loops without a click. */
export function sine(sampleRate: number, freq = 1000, seconds = 1, amp = 0.25): Float32Array {
  const cycles = Math.max(1, Math.round(freq * seconds));
  const n = Math.max(1, Math.round((cycles * sampleRate) / freq));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((TWO_PI * cycles * i) / n);
  return out;
}

/** Exponential sine sweep (Farina) with 10 ms raised-cosine fades. */
export function logSweep(
  sampleRate: number,
  f0 = 20,
  f1 = 20000,
  seconds = 10,
  amp = 0.25,
): Float32Array {
  const n = Math.max(1, Math.round(sampleRate * seconds));
  const out = new Float32Array(n);
  const ratioLn = Math.log(f1 / f0);
  const k = (TWO_PI * f0 * seconds) / ratioLn;
  const fade = Math.min(Math.round(sampleRate * 0.01), Math.floor(n / 2));
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    let v = amp * Math.sin(k * (Math.exp((t / seconds) * ratioLn) - 1));
    if (i < fade) v *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
    else if (i >= n - fade) v *= 0.5 - 0.5 * Math.cos((Math.PI * (n - 1 - i)) / fade);
    out[i] = v;
  }
  return out;
}

/** Metronome click: 4 beats per bar, 5 ms 2 kHz burst per beat, accented downbeat. */
export function click(sampleRate: number, bpm = 120, bars = 1, amp = 0.5): Float32Array {
  const beat = Math.max(1, Math.round((sampleRate * 60) / bpm));
  const beats = Math.max(1, Math.round(bars * 4));
  const out = new Float32Array(beat * beats);
  const burst = Math.min(beat, Math.max(1, Math.round(sampleRate * 0.005)));
  const decay = Math.log(1000) / burst; // −60 dB by the end of the burst
  for (let b = 0; b < beats; b++) {
    const level = b % 4 === 0 ? amp : 0.6 * amp;
    const start = b * beat;
    for (let i = 0; i < burst; i++) {
      out[start + i] = level * Math.exp(-decay * i) * Math.sin((TWO_PI * 2000 * i) / sampleRate);
    }
  }
  return out;
}

export function generate(sig: TestSignal, sampleRate: number): Float32Array {
  switch (sig) {
    case 'pink':
      return pinkNoise(sampleRate);
    case 'sine1k':
      return sine(sampleRate);
    case 'sweep':
      return logSweep(sampleRate);
    case 'click120':
      return click(sampleRate);
  }
}
