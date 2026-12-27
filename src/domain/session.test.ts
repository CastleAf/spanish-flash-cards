// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeCard, makeEvent, makeWord } from '../test/fixtures';
import { DEFAULT_SETTINGS } from './settings';
import { buildDailySession } from './session';

const NOW = new Date(2026, 10, 12, 10, 0);
const S = DEFAULT_SETTINGS;
const words = Array.from({ length: 30 }, (_, i) =>
  makeWord(`w${String(i + 1).padStart(2, '0')}`, i + 1),
);
const wid = (rank: number) => words[rank - 1]!.id;
const local = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const YESTERDAY = local(11, 10).toISOString();
const build = (
  cards: ReturnType<typeof makeCard>[],
  todayEvents: ReturnType<typeof makeEvent>[] = [],
  settings = S,
  now = NOW,
) => buildDailySession({ words, cards, todayEvents, settings, now });
const ids = (s: ReturnType<typeof build>) => s.queue.map((q) => q.cardId);
const review = (cardId: string, at: Date) =>
  makeEvent(cardId, 'review', at.toISOString(), { rating: 'good' });

describe('buildDailySession', () => {
  it('empty progress → the first 10 ES→EN cards by frequency', () => {
    const s = build([]);
    expect(ids(s)).toEqual(words.slice(0, 10).map((w) => `${w.id}:es-en`));
    expect(s.queue.every((q) => q.isNew)).toBe(true);
  });

  it('free practice today changes neither the queue nor the counts', () => {
    const due = makeCard({ wordId: wid(20), state: 2, dueAt: local(11, 9) });
    const free = [`${wid(1)}:es-en`, `${wid(20)}:en-es`].map((id) => ({
      ...review(id, local(12, 9)),
      scheduled: false,
    }));
    const capped = { ...S, maxReviews: 1 };
    expect(build([due], free, capped)).toEqual(build([due], [], capped));
  });

  it('due reviews come first, most overdue first', () => {
    const a = makeCard({ wordId: wid(20), state: 2, dueAt: local(11, 9) });
    const b = makeCard({ wordId: wid(21), state: 2, dueAt: local(10, 9) });
    const s = build([a, b]);
    expect(ids(s).slice(0, 2)).toEqual([b.id, a.id]);
    expect(s.queue.slice(0, 2).every((q) => !q.isNew)).toBe(true);
    expect(s.queue).toHaveLength(12);
    expect(s.queue.slice(2).every((q) => q.isNew)).toBe(true);
  });

  it('a Review card due later today (before 04:00 tomorrow) is due; after 04:00 it is not', () => {
    const early = makeCard({ wordId: wid(20), state: 2, dueAt: local(13, 3) });
    const late = makeCard({ wordId: wid(21), state: 2, dueAt: local(13, 4) });
    const got = ids(build([early, late]));
    expect(got[0]).toBe(early.id);
    expect(got).not.toContain(late.id);
  });

  it('a learning card due in 30 min goes after the new cards; one due now goes with reviews', () => {
    const soon = makeCard({
      wordId: wid(20),
      state: 1,
      dueAt: local(12, 10, 30),
    });
    const now = makeCard({ wordId: wid(21), state: 3, dueAt: NOW });
    const got = ids(build([soon, now]));
    expect(got[0]).toBe(now.id);
    expect(got.at(-1)).toBe(soon.id);
    expect(got).toHaveLength(12);
  });

  it('new budget = newPerDay − cards introduced today; mark-known does not count', () => {
    const today = [1, 2, 3].map((r) =>
      makeCard({
        wordId: wid(r),
        state: 2,
        dueAt: local(20, 10),
        introducedAt: local(12, 6).toISOString(),
      }),
    );
    const known = makeCard({
      wordId: wid(4),
      state: 2,
      dueAt: local(20, 10),
      markedKnown: true,
    });
    const s = build([...today, known]);
    expect(s.newToday).toBe(3);
    expect(s.queue.filter((q) => q.isNew)).toHaveLength(7);
  });

  it('EN→ES appears only after ES→EN has passed, and not on the same day', () => {
    const passed = makeCard({
      wordId: wid(1),
      state: 2,
      dueAt: local(17, 10),
      introducedAt: YESTERDAY,
      passedAt: YESTERDAY,
    });
    const got = ids(build([passed]));
    expect(got.slice(0, 2)).toEqual([`${wid(1)}:en-es`, `${wid(2)}:es-en`]);

    const today = local(12, 8);
    const sameDay = makeCard({
      wordId: wid(1),
      state: 2,
      dueAt: local(17, 10),
      introducedAt: today.toISOString(),
      passedAt: today.toISOString(),
    });
    const s = build([sameDay], [review(sameDay.id, today)]);
    expect(ids(s)).not.toContain(`${wid(1)}:en-es`);
  });

  it('buries siblings: both due → only the first; sibling reviewed today → absent', () => {
    const esEn = makeCard({ wordId: wid(5), state: 2, dueAt: local(10, 9) });
    const enEs = makeCard({
      wordId: wid(5),
      direction: 'en-es',
      state: 2,
      dueAt: local(11, 9),
    });
    const got = ids(build([esEn, enEs]));
    expect(got).toContain(esEn.id);
    expect(got).not.toContain(enEs.id);

    const doneToday = makeCard({
      wordId: wid(6),
      state: 2,
      dueAt: local(20, 10),
    });
    const dueSibling = makeCard({
      wordId: wid(6),
      direction: 'en-es',
      state: 2,
      dueAt: local(11, 9),
    });
    const got2 = ids(
      build([doneToday, dueSibling], [review(doneToday.id, local(12, 8))]),
    );
    expect(got2).not.toContain(dueSibling.id);
  });

  it('buried cards do not use up the new budget', () => {
    const done = makeCard({
      wordId: wid(1),
      state: 2,
      dueAt: local(20, 10),
      introducedAt: YESTERDAY,
      passedAt: YESTERDAY,
    });
    const s = build([done], [review(done.id, local(12, 8))]);
    // w01 EN→ES is a new candidate whose sibling was reviewed today: buried
    expect(ids(s)).not.toContain(`${wid(1)}:en-es`);
    expect(s.queue.filter((q) => q.isNew)).toHaveLength(10);
  });

  it('a marked-known card reviewed today does not reduce the new count, but counts toward maxReviews', () => {
    const known = makeCard({
      wordId: wid(30),
      state: 2,
      dueAt: local(20, 10),
      markedKnown: true,
    });
    const due = [20, 21].map((r) =>
      makeCard({ wordId: wid(r), state: 2, dueAt: local(11, r) }),
    );
    const events = [review(known.id, local(12, 8))];
    const s = build([known, ...due], events);
    expect(s.newToday).toBe(0);
    expect(s.queue.filter((q) => q.isNew)).toHaveLength(10);
    const capped = build([known, ...due], events, { ...S, maxReviews: 2 });
    expect(capped.queue.filter((q) => !q.isNew)).toHaveLength(1);
  });

  it('a card introduced and reviewed today is left out of the maxReviews offset', () => {
    const fresh = makeCard({
      wordId: wid(30),
      state: 2,
      dueAt: local(20, 10),
      introducedAt: local(12, 8).toISOString(),
    });
    const due = [20, 21].map((r) =>
      makeCard({ wordId: wid(r), state: 2, dueAt: local(11, r) }),
    );
    const s = build([fresh, ...due], [review(fresh.id, local(12, 8))], {
      ...S,
      maxReviews: 2,
    });
    expect(s.queue.filter((q) => !q.isNew)).toHaveLength(2);
  });

  it('skips suspended cards and cards whose word is not in the data', () => {
    const ghost = makeCard({
      wordId: 'retirado-n',
      state: 2,
      dueAt: new Date(2026, 10, 11),
    });
    expect(build([ghost]).queue.some((q) => q.word.id === 'retirado-n')).toBe(
      false,
    );

    const suspendedDue = makeCard({
      wordId: wid(20),
      state: 2,
      dueAt: local(11, 9),
      suspended: true,
    });
    const suspendedNew = makeCard({
      wordId: wid(1),
      state: 0,
      dueAt: local(11, 9),
      suspended: true,
    });
    const got = ids(build([suspendedDue, suspendedNew]));
    expect(got).not.toContain(suspendedDue.id);
    expect(got).not.toContain(suspendedNew.id);
  });

  it('a card row in the New state is a new candidate like a word with no row', () => {
    const reset = makeCard({ wordId: wid(1), state: 0, dueAt: local(11, 9) });
    const s = build([reset]);
    expect(ids(s)[0]).toBe(reset.id);
    expect(s.queue[0]!.isNew).toBe(true);
    expect(s.queue).toHaveLength(10);
  });

  it('maxReviews caps due reviews, counting reviews already done today', () => {
    const doneToday = [30, 29].map((r) =>
      makeCard({
        wordId: wid(r),
        state: 2,
        dueAt: local(20, 10),
        introducedAt: YESTERDAY,
      }),
    );
    const due = [20, 21, 22, 23, 24].map((r) =>
      makeCard({ wordId: wid(r), state: 2, dueAt: local(11, r) }),
    );
    const events = doneToday.map((c) => review(c.id, local(12, 8)));
    const s = build([...doneToday, ...due], events, { ...S, maxReviews: 3 });
    expect(s.queue.filter((q) => !q.isNew)).toHaveLength(1);
  });

  it('maxReviews caps Review-state cards only: a due learning card is never cut', () => {
    const learning = makeCard({
      wordId: wid(20),
      state: 1,
      dueAt: local(12, 9),
    });
    const review = makeCard({ wordId: wid(21), state: 2, dueAt: local(12, 8) });
    const s = build([learning, review], [], { ...S, maxReviews: 0 });
    expect(ids(s)).toContain(learning.id);
    expect(ids(s)).not.toContain(review.id);
  });

  it('at 00:30 the evening before still counts as today', () => {
    const a = makeCard({ wordId: wid(20), state: 2, dueAt: local(20, 10) });
    const sibling = makeCard({
      wordId: wid(20),
      direction: 'en-es',
      state: 2,
      dueAt: local(12, 9),
    });
    const events = [review(a.id, local(12, 22))];
    const late = build([a, sibling], events, S, local(13, 0, 30));
    expect(late.doneToday).toBe(1);
    expect(ids(late)).not.toContain(sibling.id);

    const morning = build([a, sibling], events, S, local(13, 4));
    expect(morning.doneToday).toBe(0);
    expect(ids(morning)).toContain(sibling.id);
  });

  it('undone reviews do not count', () => {
    const a = makeCard({ wordId: wid(20), state: 2, dueAt: local(20, 10) });
    const sibling = makeCard({
      wordId: wid(20),
      direction: 'en-es',
      state: 2,
      dueAt: local(11, 9),
    });
    const rev = review(a.id, local(12, 8));
    const undo = makeEvent(a.id, 'undo', local(12, 9).toISOString(), {
      undoes: rev.id,
    });
    const s = build([a, sibling], [rev, undo]);
    expect(s.doneToday).toBe(0);
    expect(ids(s)).toContain(sibling.id);
  });

  it('EN→ES unlocks no longer take ES→EN slots', () => {
    const cards = words.slice(0, 10).map((w) =>
      makeCard({
        wordId: w.id,
        state: 2,
        dueAt: local(17, 10),
        introducedAt: YESTERDAY,
        passedAt: YESTERDAY,
      }),
    );
    const s = build(cards);
    const newIn = (d: 'es-en' | 'en-es') =>
      s.queue.filter((q) => q.isNew && q.direction === d);
    expect(newIn('es-en')).toHaveLength(10);
    expect(newIn('en-es')).toHaveLength(10);
    expect(s.counts).toEqual({ reviews: 0, newWords: 10, production: 10 });
  });

  it('each direction stops at newPerDay minus its own introductions today', () => {
    const today = local(12, 6).toISOString();
    const far = local(20, 10);
    const forwardToday = [1, 2, 3].map((r) =>
      makeCard({
        wordId: wid(r),
        state: 2,
        dueAt: far,
        introducedAt: today,
        passedAt: today,
      }),
    );
    // words 4-5: ES→EN passed yesterday, EN→ES introduced today
    const oldForward = [4, 5].map((r) =>
      makeCard({
        wordId: wid(r),
        state: 2,
        dueAt: far,
        introducedAt: YESTERDAY,
        passedAt: YESTERDAY,
      }),
    );
    const reverseToday = [4, 5].map((r) =>
      makeCard({
        wordId: wid(r),
        direction: 'en-es',
        state: 2,
        dueAt: far,
        introducedAt: today,
        passedAt: today,
      }),
    );
    // words 6-15: ES→EN passed yesterday → 10 unlocked EN→ES candidates
    const unlocked = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((r) =>
      makeCard({
        wordId: wid(r),
        state: 2,
        dueAt: far,
        introducedAt: YESTERDAY,
        passedAt: YESTERDAY,
      }),
    );
    const events = [...forwardToday, ...reverseToday].map((c) =>
      review(c.id, local(12, 7)),
    );
    const s = build(
      [...forwardToday, ...oldForward, ...reverseToday, ...unlocked],
      events,
    );
    expect(s.newToday).toBe(5);
    expect(s.counts.newWords).toBe(7);
    expect(s.counts.production).toBe(8);
  });

  it('counts match the queue', () => {
    const dueCards = [20, 21].map((r) =>
      makeCard({ wordId: wid(r), state: 2, dueAt: local(11, r) }),
    );
    const later = makeCard({
      wordId: wid(22),
      state: 1,
      dueAt: local(12, 10, 30),
    });
    const unlocked = makeCard({
      wordId: wid(1),
      state: 2,
      dueAt: local(17, 10),
      introducedAt: YESTERDAY,
      passedAt: YESTERDAY,
    });
    const s = build([...dueCards, later, unlocked]);
    const count = (f: (q: (typeof s.queue)[number]) => boolean) =>
      s.queue.filter(f).length;
    expect(s.counts).toEqual({
      reviews: 3,
      newWords: count((q) => q.isNew && q.direction === 'es-en'),
      production: 1,
    });
    expect(s.counts.reviews).toBe(count((q) => !q.isNew));
    expect(s.counts.newWords).toBeGreaterThan(0);
  });

  it('does not mutate its inputs', () => {
    const cards = [
      makeCard({ wordId: wid(20), state: 2, dueAt: local(11, 9) }),
      makeCard({ wordId: wid(21), state: 2, dueAt: local(10, 9) }),
    ];
    const before = JSON.stringify(cards);
    build(cards);
    expect(JSON.stringify(cards)).toBe(before);
  });
});
