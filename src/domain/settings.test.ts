// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, normalizeSettings } from './settings';

describe('normalizeSettings', () => {
  it('fills defaults', () =>
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS));
  it('clamps and rounds', () => {
    expect(
      normalizeSettings({
        newPerDay: 80,
        maxReviews: -5,
        retention: 0.999,
        autoplay: false,
      }),
    ).toEqual({
      newPerDay: 50,
      maxReviews: 0,
      retention: 0.95,
      autoplay: false,
    });
    expect(
      normalizeSettings({ newPerDay: 7.6, retention: 0.8234 }),
    ).toMatchObject({
      newPerDay: 8,
      retention: 0.82,
    });
  });
  it('keeps null maxReviews (unlimited) and drops wrong types field by field', () => {
    expect(
      normalizeSettings({ maxReviews: null, newPerDay: 'x', autoplay: 'yes' }),
    ).toEqual({
      ...DEFAULT_SETTINGS,
      maxReviews: null,
    });
  });
});
