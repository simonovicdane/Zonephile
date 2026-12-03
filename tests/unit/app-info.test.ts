import { describe, expect, it } from 'vitest';
import { APP_NAME, NOT_AFFILIATED_NOTICE } from '../../src/app-info';

const BRANDS = /xone|allen\s*&\s*heath|a&h|pioneer|djm/i;

describe('app-info', () => {
  it('app name contains no brand names', () => {
    expect(APP_NAME).not.toMatch(BRANDS);
  });

  it('carries the exact non-affiliation notice', () => {
    expect(NOT_AFFILIATED_NOTICE).toBe(
      'Not affiliated with or endorsed by any mixer manufacturer.',
    );
  });
});
