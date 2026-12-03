/**
 * Pure spectrum math for offline audio tests: FFT, windowing and a Welch
 * transfer-function magnitude estimator. No DOM or Web Audio here, so the same
 * code runs under Vitest (Node) and in the browser.
 */

const isPowerOfTwo = (n: number): boolean => Number.isInteger(n) && n >= 1 && (n & (n - 1)) === 0;

/**
 * In-place iterative radix-2 Cooley–Tukey FFT, forward direction (e^{-i...}).
 * Length must be a power of two and `re` and `im` must match in length.
 */
export function fftInPlace(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  if (im.length !== n) throw new RangeError('fftInPlace: re and im must have the same length');
  if (!isPowerOfTwo(n)) throw new RangeError(`fftInPlace: length ${n} is not a power of two`);

  // Bit-reversal permutation.
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]!;
      re[i] = re[j]!;
      re[j] = tr;
      const ti = im[i]!;
      im[i] = im[j]!;
      im[j] = ti;
    }
  }

  // Butterflies. Twiddles are computed directly (not by recurrence) for accuracy.
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = (-2 * Math.PI) / size;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(step * k);
      const wi = Math.sin(step * k);
      for (let a = k; a < n; a += size) {
        const b = a + half;
        const br = re[b]!;
        const bi = im[b]!;
        const tr = br * wr - bi * wi;
        const ti = br * wi + bi * wr;
        const ar = re[a]!;
        const ai = im[a]!;
        re[b] = ar - tr;
        im[b] = ai - ti;
        re[a] = ar + tr;
        im[a] = ai + ti;
      }
    }
  }
}

/** Periodic Hann window of length n (suited to spectral analysis with overlap). */
export function hann(n: number): Float64Array {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}

/**
 * Estimate |H(f)| in dB of a linear system from its input `x` and output `y`
 * (equal length) with the H1 Welch estimator: Hann-windowed segments of `nfft`
 * samples at 50% overlap, H = Σ conj(X)·Y / Σ|X|². Returns bins 0..nfft/2.
 * Bins where the input carries essentially no power are NaN.
 */
export function transferMagnitudeDb(
  x: Float32Array,
  y: Float32Array,
  sampleRate: number,
  nfft = 8192,
): { freqs: Float64Array; db: Float64Array } {
  if (x.length !== y.length)
    throw new RangeError('transferMagnitudeDb: x and y must match in length');
  if (!isPowerOfTwo(nfft) || nfft < 2) {
    throw new RangeError(`transferMagnitudeDb: nfft ${nfft} is not a power of two`);
  }
  if (x.length < nfft) throw new RangeError('transferMagnitudeDb: fewer samples than nfft');

  const hop = nfft >> 1;
  const bins = hop + 1;
  const win = hann(nfft);
  const xr = new Float64Array(nfft);
  const xi = new Float64Array(nfft);
  const yr = new Float64Array(nfft);
  const yi = new Float64Array(nfft);
  const sxx = new Float64Array(bins);
  const sxyRe = new Float64Array(bins);
  const sxyIm = new Float64Array(bins);

  for (let start = 0; start + nfft <= x.length; start += hop) {
    for (let i = 0; i < nfft; i++) {
      const w = win[i]!;
      xr[i] = x[start + i]! * w;
      yr[i] = y[start + i]! * w;
    }
    xi.fill(0);
    yi.fill(0);
    fftInPlace(xr, xi);
    fftInPlace(yr, yi);
    for (let k = 0; k < bins; k++) {
      const a = xr[k]!;
      const b = xi[k]!;
      const c = yr[k]!;
      const d = yi[k]!;
      sxx[k] = sxx[k]! + a * a + b * b;
      // conj(X)·Y = (a − ib)(c + id)
      sxyRe[k] = sxyRe[k]! + a * c + b * d;
      sxyIm[k] = sxyIm[k]! + a * d - b * c;
    }
  }

  let maxSxx = 0;
  for (let k = 0; k < bins; k++) maxSxx = Math.max(maxSxx, sxx[k]!);
  const floor = maxSxx * 1e-12;

  const freqs = new Float64Array(bins);
  const db = new Float64Array(bins);
  for (let k = 0; k < bins; k++) {
    freqs[k] = (k * sampleRate) / nfft;
    const s = sxx[k]!;
    db[k] = s > floor ? 20 * Math.log10(Math.hypot(sxyRe[k]!, sxyIm[k]!) / s) : NaN;
  }
  return { freqs, db };
}

/**
 * RMS level in dBFS (20·log10(rms)) of the steady-state part of `y`, ignoring
 * the first `skipSeconds`. When `freq` is positive the measured span is trimmed
 * to a whole number of periods of that tone so the RMS has no partial-cycle bias.
 */
export function toneLevelDb(
  y: Float32Array,
  sampleRate: number,
  freq: number,
  skipSeconds = 0.1,
): number {
  const start = Math.round(skipSeconds * sampleRate);
  const available = y.length - start;
  if (start < 0 || available < 1) throw new RangeError('toneLevelDb: no samples after skip');

  let count = available;
  if (freq > 0 && Number.isFinite(freq)) {
    const period = sampleRate / freq;
    const cycles = Math.floor(available / period);
    if (cycles >= 1) count = Math.min(available, Math.round(cycles * period));
  }

  let sum = 0;
  for (let i = start; i < start + count; i++) {
    const v = y[i]!;
    sum += v * v;
  }
  return 20 * Math.log10(Math.sqrt(sum / count));
}

/** Min and max of `db` over bins with lo ≤ freq ≤ hi, ignoring NaN. NaN/NaN if no bin qualifies. */
export function bandStats(
  freqs: Float64Array,
  db: Float64Array,
  lo: number,
  hi: number,
): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  const n = Math.min(freqs.length, db.length);
  for (let i = 0; i < n; i++) {
    const f = freqs[i]!;
    const v = db[i]!;
    if (f < lo || f > hi || Number.isNaN(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return min === Infinity ? { min: NaN, max: NaN } : { min, max };
}
