// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeCard } from '../test/fixtures';
import { cardStatus } from './status';

const dueAt = new Date('2026-11-12T09:00:00.000Z');
type Opts = Omit<Parameters<typeof makeCard>[0], 'wordId' | 'dueAt'>;
const card = (o: Opts) => makeCard({ wordId: 'perro-n', dueAt, ...o });

describe('cardStatus', () => {
  it('no card → new', () => expect(cardStatus(undefined)).toBe('new'));
  it('suspended wins over everything', () =>
    expect(cardStatus(card({ state: 0, suspended: true }))).toBe('suspended'));
  it('New state → new', () =>
    expect(cardStatus(card({ state: 0 }))).toBe('new'));
  it('Review with interval 20 → learning, 21 → known', () => {
    expect(cardStatus(card({ state: 2, scheduledDays: 20 }))).toBe('learning');
    expect(cardStatus(card({ state: 2, scheduledDays: 21 }))).toBe('known');
  });
  it('Relearning → learning', () =>
    expect(cardStatus(card({ state: 3, scheduledDays: 30 }))).toBe('learning'));
  it('Learning with markedKnown → known', () =>
    expect(cardStatus(card({ state: 1, markedKnown: true }))).toBe('known'));
});
