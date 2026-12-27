// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { replayCard } from '../domain/replay';
import { createSchedulerPool, type SchedulerPool } from '../domain/scheduler';
import {
  gradeCard,
  markWordKnown,
  practiceCard,
  resetWord,
  rebuildCards,
  setWordSuspended,
  undoEvents,
  undoLast,
  type ActionContext,
} from './actions';
import { createDb, type AppDb } from './db';

const T = [0, 1, 2, 3, 4].map((m) => new Date(Date.UTC(2026, 10, 12, 9, m)));
const [T0, T1, T2, T3, T4] = T as [Date, Date, Date, Date, Date];
const good = {
  wordId: 'perro-n',
  direction: 'es-en',
  rating: 'good',
  mode: 'daily',
  answerMs: 0,
} as const;

let db: AppDb;
let pool: SchedulerPool;
let ctx: ActionContext;
beforeEach(async () => {
  db = createDb(`t-${crypto.randomUUID()}`);
  pool = createSchedulerPool();
  await pool.ensure([0.9]);
  ctx = { db, pool, deviceId: 'dev', retention: 0.9 };
});
afterEach(async () => {
  await db.delete();
});

describe('actions', () => {
  it('grading writes one event and the replayed card', async () => {
    const s = await gradeCard(ctx, { ...good, answerMs: 900 }, T0);
    expect(await db.events.count()).toBe(1);
    expect(await db.cards.get('perro-n:es-en')).toEqual(s);
    expect(s).toEqual(replayCard(s.id, await db.events.toArray(), pool));
  });

  it('practice reschedules a due card, and only logs the others', async () => {
    const cardId = 'perro-n:es-en';
    const input = {
      cardId,
      rating: 'good',
      mode: 'topic',
      answerMs: 0,
    } as const;
    const lastScheduled = async () =>
      (await db.events.orderBy('at').last())!.scheduled;

    await practiceCard(ctx, input, T0); // never studied
    expect(await lastScheduled()).toBe(false);
    expect(await db.cards.count()).toBe(0);

    const card = await gradeCard(ctx, good, T1);
    await practiceCard(ctx, input, T2); // not due yet
    expect(await lastScheduled()).toBe(false);
    expect(await db.cards.get(cardId)).toEqual(card);

    await practiceCard(ctx, input, card.fsrs.dueAt);
    expect(await lastScheduled()).toBe(true);
    expect((await db.cards.get(cardId))!.fsrs.reps).toBe(card.fsrs.reps + 1);
  });

  it('a card read back from IndexedDB can be graded again (Dates survive)', async () => {
    await gradeCard(ctx, { ...good }, T0);
    const stored = (await db.cards.get('perro-n:es-en'))!;
    expect(stored.fsrs.dueAt).toBeInstanceOf(Date);
    await expect(
      gradeCard(ctx, { ...good }, stored.fsrs.dueAt),
    ).resolves.toMatchObject({ fsrs: { reps: 2 } });
  });

  it('event and card commit together: a replay failure leaves no event', async () => {
    const broken = {
      ...ctx,
      pool: {
        ensure: async () => {},
        get: () => {
          throw new Error('boom');
        },
      },
    };
    await expect(gradeCard(broken, { ...good }, T0)).rejects.toThrow('boom');
    expect(await db.events.count()).toBe(0);
    expect(await db.cards.count()).toBe(0);
  });

  it('markWordKnown writes both directions with one timestamp', async () => {
    await markWordKnown(ctx, 'perro-n', 'daily', T0);
    const ev = await db.events.toArray();
    expect(ev.map((e) => e.cardId).sort()).toEqual([
      'perro-n:en-es',
      'perro-n:es-en',
    ]);
    expect(new Set(ev.map((e) => e.at)).size).toBe(1);
    expect((await db.cards.toArray()).every((c) => c.markedKnown)).toBe(true);
  });

  it('undo after mark-known restores both directions to no row', async () => {
    await markWordKnown(ctx, 'perro-n', 'daily', T0);
    expect((await undoLast(ctx, T1)).sort()).toEqual([
      'perro-n:en-es',
      'perro-n:es-en',
    ]);
    expect(await db.cards.count()).toBe(0);
  });

  it('two undos walk back two actions; a third finds nothing', async () => {
    await gradeCard(ctx, { ...good }, T0);
    await gradeCard(ctx, { ...good, wordId: 'gato-n' }, T1);
    expect(await undoLast(ctx, T2)).toEqual(['gato-n:es-en']);
    expect(await undoLast(ctx, T3)).toEqual(['perro-n:es-en']);
    const before = await db.events.count();
    expect(await undoLast(ctx, T4)).toEqual([]);
    expect(await db.events.count()).toBe(before);
    expect(await db.cards.count()).toBe(0);
  });

  it('undo events carry the target card and event id, and are never undone', async () => {
    await gradeCard(ctx, { ...good }, T0);
    const target = (await db.events.toArray())[0]!;
    await undoLast(ctx, T1);
    const undo = (await db.events.toArray()).find((e) => e.kind === 'undo')!;
    expect(undo).toMatchObject({
      cardId: target.cardId,
      undoes: target.id,
      mode: 'manual',
    });
    expect(await undoLast(ctx, T2)).toEqual([]);
  });

  it('reset and suspend are word-level', async () => {
    await markWordKnown(ctx, 'perro-n', 'daily', T0);
    await setWordSuspended(ctx, 'perro-n', true, T1);
    let cards = await db.cards.toArray();
    expect(cards).toHaveLength(2);
    expect(cards.every((c) => c.suspended)).toBe(true);
    await setWordSuspended(ctx, 'perro-n', false, T2);
    cards = await db.cards.toArray();
    expect(cards.every((c) => !c.suspended)).toBe(true);
    await resetWord(ctx, 'perro-n', T3);
    cards = await db.cards.toArray();
    expect(cards).toHaveLength(2);
    expect(cards.every((c) => c.fsrs.state === 0 && !c.markedKnown)).toBe(true);
  });

  it('a retention change applies to new events only', async () => {
    await gradeCard(ctx, { ...good }, T0);
    const ctx2 = { ...ctx, retention: 0.8 };
    await gradeCard(ctx2, { ...good, wordId: 'gato-n' }, T1);
    const ev = await db.events.orderBy('at').toArray();
    expect(ev.map((e) => e.retention)).toEqual([0.9, 0.8]);
    // Grading the first card again under 0.8 keeps its first event at 0.9.
    await gradeCard(ctx2, { ...good }, T2);
    const perro = await db.events
      .where('cardId')
      .equals('perro-n:es-en')
      .sortBy('at');
    expect(perro.map((e) => e.retention)).toEqual([0.9, 0.8]);
    expect(await db.cards.get('perro-n:es-en')).toEqual(
      replayCard('perro-n:es-en', perro, pool),
    );
  });

  it('undoLast walks back through actions even when the clock stepped back', async () => {
    await gradeCard(ctx, { ...good, wordId: 'w1-n' }, T1);
    await gradeCard(ctx, { ...good, wordId: 'w2-n' }, T2);
    const early = new Date(T0.getTime() - 60_000);
    expect(await undoLast(ctx, early)).toEqual(['w2-n:es-en']);
    expect(await undoLast(ctx, early)).toEqual(['w1-n:es-en']);
    expect(await undoLast(ctx, early)).toEqual([]);
  });

  it('undoing a multi-event action after an earlier undo removes both directions', async () => {
    await markWordKnown(ctx, 'w1-n', 'manual', T0);
    await gradeCard(ctx, { ...good, wordId: 'w2-n' }, T1);
    expect(await undoLast(ctx, T2)).toEqual(['w2-n:es-en']);
    expect((await undoLast(ctx, T3)).sort()).toEqual([
      'w1-n:en-es',
      'w1-n:es-en',
    ]);
    expect(await db.cards.count()).toBe(0);
  });
  it('word actions return the ids they appended', async () => {
    const ids = await markWordKnown(ctx, 'perro-n', 'manual', T0);
    expect(ids).toHaveLength(2);
    expect(
      (await db.events.bulkGet(ids)).every((e) => e?.kind === 'mark-known'),
    ).toBe(true);
  });

  it('undoEvents reverts exactly those events even when a later action exists', async () => {
    const ids = await markWordKnown(ctx, 'perro-n', 'manual', T0);
    await gradeCard(
      ctx,
      {
        wordId: 'gato-n',
        direction: 'es-en',
        rating: 'good',
        mode: 'daily',
        answerMs: 0,
      },
      T1,
    );
    const changed = await undoEvents(ctx, ids, T2);
    expect(changed.sort()).toEqual(['perro-n:en-es', 'perro-n:es-en']);
    expect(await db.cards.get('perro-n:es-en')).toBeUndefined();
    expect(await db.cards.get('gato-n:es-en')).toBeDefined();
  });

  it('undoEvents skips ids already undone and returns []', async () => {
    const ids = await markWordKnown(ctx, 'perro-n', 'manual', T0);
    await undoEvents(ctx, ids, T1);
    const before = await db.events.count();
    expect(await undoEvents(ctx, ids, T2)).toEqual([]);
    expect(await undoEvents(ctx, ['unknown-id'], T2)).toEqual([]);
    expect(await db.events.count()).toBe(before);
  });

  it('rebuildCards writes replayed rows and deletes fully undone ones', async () => {
    const base = {
      deviceId: 'dev',
      retention: 0.9,
      answerMs: 0,
      scheduled: true,
      mode: 'manual' as const,
    };
    await db.events.bulkAdd([
      {
        ...base,
        id: 'a1',
        cardId: 'perro-n:es-en',
        kind: 'mark-known',
        at: T0.toISOString(),
      },
      {
        ...base,
        id: 'b1',
        cardId: 'gato-n:es-en',
        kind: 'mark-known',
        at: T0.toISOString(),
      },
      {
        ...base,
        id: 'b2',
        cardId: 'gato-n:es-en',
        kind: 'undo',
        undoes: 'b1',
        at: T1.toISOString(),
      },
    ]);
    await db.cards.put({
      ...replayCard(
        'perro-n:es-en',
        await db.events.where('cardId').equals('perro-n:es-en').toArray(),
        pool,
      )!,
      id: 'gato-n:es-en',
      wordId: 'gato-n',
    });
    await rebuildCards(ctx, ['perro-n:es-en', 'gato-n:es-en']);
    expect(await db.cards.get('perro-n:es-en')).toEqual(
      replayCard(
        'perro-n:es-en',
        await db.events.where('cardId').equals('perro-n:es-en').toArray(),
        pool,
      ),
    );
    expect(await db.cards.get('gato-n:es-en')).toBeUndefined();
  });

  it('rebuildCards adds only the events not already present and returns that count', async () => {
    const base = {
      deviceId: 'dev',
      retention: 0.9,
      answerMs: 0,
      scheduled: true,
      mode: 'manual' as const,
      kind: 'mark-known' as const,
      cardId: 'perro-n:es-en',
    };
    const have = { ...base, id: 'a1', at: T0.toISOString() };
    const fresh = {
      ...base,
      id: 'a2',
      cardId: 'gato-n:es-en',
      at: T1.toISOString(),
    };
    await db.events.add(have);
    const added = await rebuildCards(
      ctx,
      ['perro-n:es-en', 'gato-n:es-en'],
      [{ ...have, at: T4.toISOString() }, fresh],
    );
    expect(added).toBe(1);
    expect(await db.events.count()).toBe(2);
    expect((await db.events.get('a1'))!.at).toBe(T0.toISOString());
    expect((await db.cards.toArray()).map((c) => c.id).sort()).toEqual([
      'gato-n:es-en',
      'perro-n:es-en',
    ]);
  });
});
