// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { makeEvent } from '../test/fixtures';
import { liveEvents, replayCard } from './replay';
import { createSchedulerPool } from './scheduler';
import { cardStatus } from './status';

const C = 'perro-n:es-en';
const T0 = '2026-11-12T09:00:00.000Z';
const T1 = '2026-11-12T10:00:00.000Z';
const T2 = '2026-11-12T11:00:00.000Z';
const pool = createSchedulerPool();

beforeAll(() => pool.ensure([0.8, 0.9, 0.95]));

describe('liveEvents', () => {
  it('drops undo events and what they undo; sorts by (at, id)', () => {
    const a = makeEvent(C, 'review', T1, { id: 'b', rating: 'good' });
    const b = makeEvent(C, 'review', T1, { id: 'a', rating: 'good' });
    const c = makeEvent(C, 'review', T2, { id: 'c', rating: 'good' });
    const u = makeEvent(C, 'undo', T2, { id: 'u', undoes: 'c' });
    expect(liveEvents([u, c, a, b]).map((e) => e.id)).toEqual(['a', 'b']);
  });
});

describe('replayCard', () => {
  it('no live events → undefined', () =>
    expect(replayCard(C, [], pool)).toBeUndefined());

  it('good on a new card → Review state, introduced and passed', () => {
    const s = replayCard(
      C,
      [makeEvent(C, 'review', T0, { rating: 'good' })],
      pool,
    )!;
    expect(s.fsrs.state).toBe(2);
    expect(s.introducedAt).toBe(T0);
    expect(s.passedAt).toBe(T0);
    expect(s.fsrs.dueAt).toBeInstanceOf(Date);
  });

  it('again on a new card → introduced, not passed, due in 1 minute', () => {
    const s = replayCard(
      C,
      [makeEvent(C, 'review', T0, { rating: 'again' })],
      pool,
    )!;
    expect(s.introducedAt).toBe(T0);
    expect(s.passedAt).toBeUndefined();
    expect(s.fsrs.dueAt.getTime() - Date.parse(T0)).toBe(60_000);
  });

  it('an undone event is skipped; undoing everything → undefined', () => {
    const g = makeEvent(C, 'review', T0, { rating: 'good' });
    const e = makeEvent(C, 'review', T1, { rating: 'easy' });
    const u = makeEvent(C, 'undo', T2, { undoes: e.id });
    expect(replayCard(C, [g, e, u], pool)).toEqual(replayCard(C, [g], pool));
    expect(
      replayCard(C, [g, makeEvent(C, 'undo', T2, { undoes: g.id })], pool),
    ).toBeUndefined();
  });

  it('mark-known pushes 180 days and is known; a later again clears it', () => {
    const k = replayCard(C, [makeEvent(C, 'mark-known', T0)], pool)!;
    expect(k.fsrs.dueAt.getTime() - Date.parse(T0)).toBe(180 * 86_400_000);
    expect(k.fsrs.scheduledDays).toBe(180);
    expect(k.markedKnown).toBe(true);
    expect(cardStatus(k)).toBe('known');
    expect(k.introducedAt).toBeUndefined();
    expect(k.passedAt).toBe(T0);
    const due = k.fsrs.dueAt.toISOString();
    const f = replayCard(
      C,
      [
        makeEvent(C, 'mark-known', T0),
        makeEvent(C, 'review', due, { rating: 'again' }),
      ],
      pool,
    )!;
    expect(f.markedKnown).toBe(false);
  });

  it('reset → New with progress fields cleared', () => {
    const s = replayCard(
      C,
      [
        makeEvent(C, 'review', T0, { rating: 'good' }),
        makeEvent(C, 'reset', T1),
      ],
      pool,
    )!;
    expect(s.fsrs.state).toBe(0);
    expect([s.introducedAt, s.passedAt, s.markedKnown]).toEqual([
      undefined,
      undefined,
      false,
    ]);
  });

  it('a marked-known card is not introduced by its first review; after a reset it is', () => {
    const known = replayCard(C, [makeEvent(C, 'mark-known', T0)], pool)!;
    const due = known.fsrs.dueAt.toISOString();
    const reviewed = replayCard(
      C,
      [
        makeEvent(C, 'mark-known', T0),
        makeEvent(C, 'review', due, { rating: 'good' }),
      ],
      pool,
    )!;
    expect(reviewed.introducedAt).toBeUndefined();

    const afterReset = replayCard(
      C,
      [
        makeEvent(C, 'mark-known', T0),
        makeEvent(C, 'reset', T1),
        makeEvent(C, 'review', T2, { rating: 'good' }),
      ],
      pool,
    )!;
    expect(afterReset.introducedAt).toBe(T2);
  });

  it('suspend / unsuspend toggle the flag', () => {
    const sus = makeEvent(C, 'suspend', T0);
    expect(replayCard(C, [sus], pool)!.suspended).toBe(true);
    expect(
      replayCard(C, [sus, makeEvent(C, 'unsuspend', T1)], pool)!.suspended,
    ).toBe(false);
  });

  it('unscheduled reviews do not move FSRS', () => {
    const g = makeEvent(C, 'review', T0, { rating: 'good' });
    const free = makeEvent(C, 'review', T1, {
      rating: 'again',
      scheduled: false,
    });
    expect(replayCard(C, [g, free], pool)!.fsrs).toEqual(
      replayCard(C, [g], pool)!.fsrs,
    );
  });

  it('free practice before the first scheduled review leaves no trace', () => {
    const free = makeEvent(C, 'review', T0, {
      rating: 'good',
      scheduled: false,
    });
    const g = makeEvent(C, 'review', T1, { rating: 'good' });
    expect(replayCard(C, [free], pool)).toBeUndefined();
    expect(replayCard(C, [free, g], pool)).toEqual(replayCard(C, [g], pool));
  });

  it('each event uses its own retention', () => {
    const at = (r: number) =>
      replayCard(
        C,
        [makeEvent(C, 'review', T0, { rating: 'good', retention: r })],
        pool,
      )!.fsrs.dueAt.getTime();
    expect(at(0.8)).toBeGreaterThan(at(0.95));
  });

  it('8 lapses → leech', () => {
    const events = [makeEvent(C, 'review', T0, { rating: 'good' })];
    let state = replayCard(C, events, pool)!;
    for (let i = 1; i <= 8; i++) {
      events.push(
        makeEvent(C, 'review', state.fsrs.dueAt.toISOString(), {
          rating: 'again',
        }),
      );
      state = replayCard(C, events, pool)!;
      events.push(
        makeEvent(C, 'review', state.fsrs.dueAt.toISOString(), {
          rating: 'good',
        }),
      );
      state = replayCard(C, events, pool)!;
      expect(state.fsrs.lapses).toBe(i);
      expect(state.leech).toBe(i >= 8);
    }
  });

  it('is deterministic and order-independent of the input array', () => {
    const evs = [
      makeEvent(C, 'review', T0, { rating: 'good' }),
      makeEvent(C, 'suspend', T1),
      makeEvent(C, 'review', T2, { rating: 'again' }),
      makeEvent(C, 'unsuspend', '2026-11-12T12:00:00.000Z'),
    ];
    const a = replayCard(C, evs, pool);
    expect(a).toEqual(replayCard(C, [...evs].reverse(), pool));
    expect(a).toEqual(replayCard(C, evs, pool));
    expect(a!.suspended).toBe(false);
  });
});
