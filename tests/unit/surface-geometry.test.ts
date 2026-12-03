import { describe, expect, it } from 'vitest';
import { arcPath, polar } from '../../src/surface/Knob';
import { capOffset } from '../../src/surface/Fader';
import { positionOffsets } from '../../src/surface/Choice';
import { litCount, segmentColor } from '../../src/surface/Meter';

describe('knob geometry', () => {
  it('polar: 0° is straight up, 90° is right', () => {
    const up = polar(10, 0);
    expect(up.x).toBeCloseTo(0, 9);
    expect(up.y).toBeCloseTo(-10, 9);
    const right = polar(10, 90);
    expect(right.x).toBeCloseTo(10, 9);
    expect(right.y).toBeCloseTo(0, 9);
  });

  it('arcPath sets large-arc only for spans over 180°', () => {
    expect(arcPath(5, -150, 150)).toMatch(/A 5 5 0 1 1|A5 5 0 1 1|5 5 0 1 1/);
    expect(arcPath(5, 0, 90)).toMatch(/0 0 1/);
    expect(arcPath(5, 90, 0)).toBe(arcPath(5, 0, 90));
  });
});

describe('fader geometry', () => {
  it('vertical: 0 at bottom, 1 at top (up is negative y)', () => {
    expect(capOffset(0, 60, 'vertical')).toBe(30);
    expect(capOffset(1, 60, 'vertical')).toBe(-30);
    expect(capOffset(0.5, 60, 'vertical')).toBeCloseTo(0, 9);
  });
  it('horizontal: 0 at left, 1 at right', () => {
    expect(capOffset(0, 70, 'horizontal')).toBe(-35);
    expect(capOffset(1, 70, 'horizontal')).toBe(35);
  });
});

describe('choice layout', () => {
  it('spreads positions symmetrically', () => {
    expect(positionOffsets(3, 20)).toEqual([-10, 0, 10]);
    expect(positionOffsets(1, 20)).toEqual([0]);
  });
});

describe('meter', () => {
  it('colours top red, next two amber, rest green', () => {
    expect(segmentColor(11, 12)).toBe('red');
    expect(segmentColor(10, 12)).toBe('amber');
    expect(segmentColor(9, 12)).toBe('amber');
    expect(segmentColor(8, 12)).toBe('green');
    expect(segmentColor(0, 12)).toBe('green');
  });
  it('lights a fraction of segments', () => {
    expect(litCount(0, 12)).toBe(0);
    expect(litCount(0.5, 12)).toBe(6);
    expect(litCount(1, 12)).toBe(12);
  });
});
