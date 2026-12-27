// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeCard, makeEvent, makeWord } from '../test/fixtures';
import { DEFAULT_SETTINGS } from './settings';
import { todayStats, tomorrowPreview } from './stats';

const NOW = new Date(2026, 10, 12, 10, 0);
const local = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const words = Array.from({ length: 30 }, (_, i) =>
  makeWord(`w${String(i + 1).padStart(2, '0')}`, i + 1),
);
const introducedCard = (wordId: string) =>
  makeCard({
    wordId,
    state: 2,
    dueAt: local(20, 10),
    introducedAt: local(12, 6).toISOString(),
  });
const rate = (cardId: string, at: Date, rating: 'again' | 'good' | 'easy') =>
  makeEvent(cardId, 'review', at.toISOString(), { rating });

describe('todayStats', () => {
  it('rememberedPct uses each card first live review today', () => {
    const a = introducedCard(words[0]!.id);
    const b = introducedCard(words[1]!.id);
    const todayEvents = [
      rate(a.id, local(12, 8), 'again'),
      rate(a.id, local(12, 9), 'good'),
      rate(b.id, local(12, 8, 30), 'good'),
    ];
    expect(todayStats({ cards: [a, b], todayEvents, now: NOW })).toEqual({
      reviewed: 2,
      newWords: 2,
      rememberedPct: 50,
    });
  });

  it('free practice does not count', () => {
    const free = {
      ...rate(`${words[0]!.id}:es-en`, local(12, 8), 'good'),
      scheduled: false,
    };
    expect(
      todayStats({ cards: [], todayEvents: [free], now: NOW }).reviewed,
    ).toBe(0);
  });

  it('undone reviews do not count; no reviews → null', () => {
    expect(
      todayStats({ cards: [], todayEvents: [], now: NOW }).rememberedPct,
    ).toBeNull();

    const a = introducedCard(words[0]!.id);
    const rev = rate(a.id, local(12, 8), 'good');
    const undo = makeEvent(a.id, 'undo', local(12, 9).toISOString(), {
      undoes: rev.id,
    });
    expect(
      todayStats({ cards: [a], todayEvents: [rev, undo], now: NOW }),
    ).toEqual({ reviewed: 0, newWords: 1, rememberedPct: null });
  });

  it('newWords counts only ES→EN introductions since the study-day start', () => {
    const today = introducedCard(words[0]!.id);
    const yesterday = makeCard({
      wordId: words[1]!.id,
      state: 2,
      dueAt: local(20, 10),
      introducedAt: local(11, 10).toISOString(),
    });
    const reverse = makeCard({
      wordId: words[2]!.id,
      direction: 'en-es',
      state: 2,
      dueAt: local(20, 10),
      introducedAt: local(12, 6).toISOString(),
    });
    expect(
      todayStats({
        cards: [today, yesterday, reverse],
        todayEvents: [],
        now: NOW,
      }).newWords,
    ).toBe(1);
  });
});

describe('tomorrowPreview', () => {
  it('counts tomorrow due reviews and both new budgets', () => {
    const due = makeCard({
      wordId: words[19]!.id,
      state: 2,
      dueAt: local(13, 10),
    });
    expect(
      tomorrowPreview({
        words,
        cards: [due],
        settings: DEFAULT_SETTINGS,
        now: NOW,
      }),
    ).toEqual({ reviews: 1, newCards: 10 });
  });
});
