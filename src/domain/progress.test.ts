// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeCard, makeEvent, makeWord } from '../test/fixtures';
import {
  dailyTotals,
  forecast,
  knownByLevel,
  streak,
  trueRetention,
  withGoal,
} from './progress';
import type { Goal } from './settings';
import type { ReviewLog } from './types';

// Thursday 12 November 2026, 10:00.
const NOW = new Date(2026, 10, 12, 10, 0);
const local = (d: number, h = 9, m = 0) => new Date(2026, 10, d, h, m);
const TWO: Goal[] = [{ from: '', cards: 2 }];

let n = 0;
const review = (at: Date, over: Partial<ReviewLog> = {}) =>
  makeEvent(over.cardId ?? `w${n++}:es-en`, 'review', at.toISOString(), {
    rating: 'good',
    ...over,
  });
/** Two answers, i.e. the goal, on each of these November days. */
const met = (...days: number[]) =>
  dailyTotals(days.flatMap((d) => [review(local(d)), review(local(d))]));

describe('dailyTotals', () => {
  it('counts practice, drops undone answers, caps idle time, and turns over at 04:00', () => {
    const undone = review(local(12), { id: 'x' });
    const totals = dailyTotals([
      review(local(12, 3, 59), { answerMs: 1000 }),
      review(local(12, 4), { answerMs: 3_600_000 }),
      review(local(12, 5), { answerMs: 1000, scheduled: false }),
      undone,
      makeEvent(undone.cardId, 'undo', NOW.toISOString(), { undoes: 'x' }),
      makeEvent('w:es-en', 'mark-known', NOW.toISOString()),
    ]);
    expect(totals.get(local(11, 4).getTime())).toEqual({ cards: 1, ms: 1000 });
    expect(totals.get(local(12, 4).getTime())).toEqual({ cards: 2, ms: 61000 });
  });
});

describe('streak', () => {
  const days = (totals: ReturnType<typeof met>, freeze = false, goals = TWO) =>
    streak({ totals, goals, freeze, now: NOW });

  it('today adds once its goal is met, and does not break the streak before that', () => {
    expect(days(met(10, 11)).days).toBe(2);
    expect(days(met(10, 11, 12)).days).toBe(3);
    expect(days(met(10)).days).toBe(0);
    expect(days(met()).days).toBe(0);
  });

  it('a freeze covers one missed day per week, without counting it', () => {
    // Wed 11 missed; Mon 9 and Tue 10 met.
    expect(days(met(9, 10, 12), true)).toEqual({
      days: 3,
      frozen: new Set([local(11, 4).getTime()]),
    });
    expect(days(met(9, 10, 12), false).days).toBe(1);
    // Two missed days in one week break it.
    expect(days(met(9, 12), true).days).toBe(1);
    // Sun 8 and Mon 9 are in different weeks.
    expect(days(met(6, 7, 10, 11), true).days).toBe(4);
  });

  it('a freeze with nothing before it is not shown', () =>
    expect(days(met(12), true).frozen.size).toBe(0));

  it('raising the goal keeps the days that met the old one', () => {
    const goals = withGoal(withGoal(TWO, 30, NOW), 50, NOW);
    expect(goals).toEqual([
      { from: '', cards: 2 },
      { from: local(12, 4).toISOString(), cards: 50 },
    ]);
    expect(days(met(10, 11, 12), false, goals).days).toBe(2);
  });
});

describe('trueRetention', () => {
  const C = { cardId: 'a:es-en' };
  it('skips introductions, same-day repeats, free practice and old reviews', () => {
    const events = [
      review(new Date(2026, 8, 1), C),
      review(new Date(2026, 8, 5), C), // older than 30 days
      review(local(5), { ...C, rating: 'again' }), // counts: forgotten
      review(local(5, 10), C), // same day
      review(local(8), { ...C, scheduled: false }), // free practice
      review(local(10), C), // counts: remembered
      makeEvent('b:es-en', 'mark-known', local(1).toISOString()),
      review(local(9), { cardId: 'b:es-en' }), // counts: remembered
      review(local(10), { cardId: 'c:es-en' }), // introduced
    ];
    expect(trueRetention(events, NOW)).toEqual({ reviews: 3, remembered: 2 });
  });
  it('a reset card starts again as new', () => {
    const events = [
      review(local(1), C),
      makeEvent(C.cardId, 'reset', local(2).toISOString()),
      review(local(5), C),
    ];
    expect(trueRetention(events, NOW).reviews).toBe(0);
  });
});

const words = ['a', 'b', 'c', 'd', 'e'].map((l, i) =>
  makeWord(l, i, { id: l, cefr: i < 3 ? 'A1' : 'B2' }),
);

it('forecast: overdue counts today; new, suspended and retired cards are left out', () => {
  const card = (wordId: string, dueAt: Date, over = {}) =>
    makeCard({ wordId, state: 2, dueAt, ...over });
  const counts = forecast(
    words,
    [
      card('a', local(1)),
      card('b', local(13, 3)), // still today: before 04:00
      card('c', local(13, 4)),
      card('d', local(14), { suspended: true }),
      card('e', local(14), { state: 0 }),
      card('gone', local(14)),
      card('a', new Date(2027, 5, 1), { direction: 'en-es' }),
    ],
    NOW,
  );
  expect(counts).toHaveLength(30);
  expect(counts.slice(0, 3)).toEqual([2, 1, 0]);
  expect(counts.reduce((a, b) => a + b)).toBe(3);
});

it('knownByLevel counts known words out of all words of the level', () => {
  const known = makeCard({
    wordId: 'a',
    state: 2,
    dueAt: NOW,
    scheduledDays: 21,
  });
  const rows = knownByLevel(words, new Map([[known.id, known]]));
  expect(rows[0]).toEqual({ level: 'A1', known: 1, total: 3 });
  expect(rows[3]).toEqual({ level: 'B2', known: 0, total: 2 });
});
