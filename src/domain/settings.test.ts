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
      ...DEFAULT_SETTINGS,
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
  it('goals: keeps valid ones in order, and always has one from the start', () => {
    const late = { from: '2026-11-12T04:00:00.000Z', cards: 20 };
    const first = { from: '', cards: 15 };
    expect(normalizeSettings({ goals: [late, first] }).goals).toEqual([
      first,
      late,
    ]);
    expect(
      normalizeSettings({ goals: [{ ...late, cards: 999 }, { from: 1 }, null] })
        .goals,
    ).toEqual([...DEFAULT_SETTINGS.goals, { ...late, cards: 200 }]);
  });
  it('keeps null maxReviews (unlimited) and drops wrong types field by field', () => {
    expect(
      normalizeSettings({ maxReviews: null, newPerDay: 'x', autoplay: 'yes' }),
    ).toEqual({
      ...DEFAULT_SETTINGS,
      maxReviews: null,
    });
  });
  it('falls back to null (unlimited) for wrong-typed maxReviews and rounds numbers', () => {
    expect(normalizeSettings({ maxReviews: 'x' }).maxReviews).toBeNull();
    expect(normalizeSettings({ maxReviews: NaN }).maxReviews).toBeNull();
    expect(normalizeSettings({ maxReviews: 10.6 }).maxReviews).toBe(11);
  });
});
