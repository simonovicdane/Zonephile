/**
 * Pure crossfader gain laws. x is the fader position: 0 = full X side, 1 = full Y side.
 * Returns linear gains (0..1) for each side. No DOM or Web Audio here.
 */

export type CrossfaderLaw = 'constantPower' | 'linear' | 'fastCut';

const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

/**
 * @param cut fast-cut point as a fraction of travel (default 0.03). Only used by `fastCut`;
 *   the opposite side reaches unity once x is within `cut` of its end.
 */
export function crossfaderGains(
  law: CrossfaderLaw,
  x: number,
  cut = 0.03,
): { x: number; y: number } {
  const p = clamp01(x);
  let gX: number;
  let gY: number;
  switch (law) {
    case 'constantPower':
      // Endpoints are set exactly so cos(pi/2) does not leak ~6e-17 into a silent side.
      if (p === 0) {
        gX = 1;
        gY = 0;
      } else if (p === 1) {
        gX = 0;
        gY = 1;
      } else {
        gX = Math.cos((Math.PI * p) / 2);
        gY = Math.sin((Math.PI * p) / 2);
      }
      break;
    case 'linear':
      gX = 1 - p;
      gY = p;
      break;
    case 'fastCut':
      if (!(cut > 0)) throw new RangeError(`fastCut point must be > 0, got ${cut}`);
      gX = Math.min(1, (1 - p) / cut);
      gY = Math.min(1, p / cut);
      break;
  }
  return { x: clamp01(gX), y: clamp01(gY) };
}
