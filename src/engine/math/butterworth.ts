/**
 * Pure filter-design math: Butterworth and Linkwitz-Riley section Q values.
 * Each value is the Q of one 2nd-order biquad section. No DOM or Web Audio here.
 */

/**
 * Q of each 2nd-order section of an even-order Butterworth filter:
 * Q_k = 1 / (2 · sin((2k − 1)·π / (2·order))), k = 1..order/2, ascending.
 */
export function butterworthQs(order: number): number[] {
  if (!Number.isInteger(order) || order < 2 || order % 2 !== 0) {
    throw new RangeError(`Butterworth order must be an even integer >= 2, got ${order}`);
  }
  const qs: number[] = [];
  for (let k = 1; k <= order / 2; k++) {
    qs.push(1 / (2 * Math.sin(((2 * k - 1) * Math.PI) / (2 * order))));
  }
  return qs.sort((a, b) => a - b);
}

/**
 * Sections of a Linkwitz-Riley filter of order L: two cascaded Butterworth filters of order L/2.
 * Supported orders: 4 and 8.
 */
export function linkwitzRileySections(lrOrder: number): number[] {
  assertLrOrder(lrOrder);
  const half = butterworthQs(lrOrder / 2);
  return [...half, ...half];
}

/**
 * Sections of the all-pass that matches an LR crossover's summed phase: butterworthQs(L/2),
 * each used as a 2nd-order all-pass section. Supported orders: 4 and 8.
 */
export function linkwitzRileyAllpassQs(lrOrder: number): number[] {
  assertLrOrder(lrOrder);
  return butterworthQs(lrOrder / 2);
}

function assertLrOrder(lrOrder: number): void {
  if (lrOrder !== 4 && lrOrder !== 8) {
    throw new RangeError(`Linkwitz-Riley order must be 4 or 8, got ${lrOrder}`);
  }
}
