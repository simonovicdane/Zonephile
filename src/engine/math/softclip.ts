/**
 * Pure soft-clip curve generation for a WaveShaper. No DOM or Web Audio here.
 */

/**
 * WaveShaper curve. Index i (0..size-1) stands for normalized input u = −1 + 2i/(size−1) and
 * holds tanh(headroom·u). The engine scales input by 1/headroom before the shaper, so the
 * overall transfer is y = tanh(x) for |x| ≤ headroom.
 *
 * @param size number of samples; must be odd and >= 3 so that u = 0 lands exactly on a sample.
 */
export function makeTanhCurve(size: number, headroom: number): Float32Array {
  if (!Number.isInteger(size) || size < 3 || size % 2 === 0) {
    throw new RangeError(`Curve size must be an odd integer >= 3, got ${size}`);
  }
  const curve = new Float32Array(size);
  const last = size - 1;
  for (let i = 0; i < size; i++) {
    const u = -1 + (2 * i) / last;
    curve[i] = Math.tanh(headroom * u);
  }
  return curve;
}
