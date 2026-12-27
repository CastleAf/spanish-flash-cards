import { DIRECTIONS, cardIdOf } from '../domain/ids';
import { replayCard } from '../domain/replay';
import type { SchedulerPool } from '../domain/scheduler';
import { isDue } from '../domain/session';
import type {
  CardState,
  Direction,
  Rating,
  ReviewLog,
  StudyMode,
} from '../domain/types';
import type { AppDb } from './db';

export interface ActionContext {
  db: AppDb;
  pool: SchedulerPool;
  deviceId: string;
  /** The retention in effect for new events; rebuild the context after `saveSettings` changes it. */
  retention: number;
}

export type NewEvent = Pick<ReviewLog, 'cardId' | 'kind' | 'mode'> &
  Partial<Pick<ReviewLog, 'rating' | 'undoes' | 'answerMs' | 'scheduled'>>;

/** Replays each card from its events and writes the row (or deletes it). Call inside a `rw` transaction on cards and events. */
async function replayInto(
  db: AppDb,
  pool: SchedulerPool,
  cardIds: readonly string[],
): Promise<void> {
  for (const cardId of cardIds) {
    const log = await db.events.where('cardId').equals(cardId).toArray();
    const card = replayCard(cardId, log, pool);
    if (card) await db.cards.put(card);
    else await db.cards.delete(cardId);
  }
}

/** One of two writers of `db.cards` (the other is `rebuildCards`): events and replayed cards commit together. Returns the ids appended. */
export async function appendEvents(
  ctx: ActionContext,
  events: NewEvent[],
  now: Date,
): Promise<string[]> {
  const { db, pool } = ctx;
  const cardIds = [...new Set(events.map((e) => e.cardId))];
  // Schedulers are async to build, so load them before the transaction.
  const existing = await db.events.where('cardId').anyOf(cardIds).toArray();
  await pool.ensure([ctx.retention, ...existing.map((e) => e.retention)]);

  const at = now.toISOString();
  const rows: ReviewLog[] = events.map((e) => ({
    ...e,
    id: crypto.randomUUID(),
    at,
    deviceId: ctx.deviceId,
    retention: ctx.retention,
    answerMs: e.answerMs ?? 0,
    scheduled: e.scheduled ?? true,
  }));

  await db.transaction('rw', db.events, db.cards, async () => {
    await db.events.bulkAdd(rows);
    await replayInto(db, pool, cardIds);
  });
  return rows.map((r) => r.id);
}

/**
 * Rebuilds the given cards from their events (e.g. after an import). The other writer of `db.cards`.
 * `add` events (an import) are inserted in the same transaction unless their id is already stored;
 * returns how many were actually added.
 */
export async function rebuildCards(
  ctx: ActionContext,
  cardIds: readonly string[],
  add: readonly ReviewLog[] = [],
): Promise<number> {
  const { db, pool } = ctx;
  const existing = await db.events
    .where('cardId')
    .anyOf([...cardIds])
    .toArray();
  await pool.ensure([
    ...existing.map((e) => e.retention),
    ...add.map((e) => e.retention),
  ]);
  return db.transaction('rw', db.events, db.cards, async () => {
    const have = await db.events.bulkGet(add.map((e) => e.id));
    const seen = new Set<string>();
    const fresh = add.filter((e, i) => {
      if (have[i] || seen.has(e.id)) return false;
      seen.add(e.id);
      return true;
    });
    if (fresh.length > 0) await db.events.bulkAdd(fresh);
    await replayInto(db, pool, cardIds);
    return fresh.length;
  });
}

/** Undoes exactly the given events (skipping any already undone); returns the card ids changed. */
export async function undoEvents(
  ctx: ActionContext,
  ids: readonly string[],
  now: Date,
): Promise<string[]> {
  const targets = (await ctx.db.events.bulkGet([...ids])).filter(
    (e): e is ReviewLog => !!e && e.kind !== 'undo',
  );
  if (targets.length === 0) return [];
  const undone = new Set<string>();
  await ctx.db.events
    .where('cardId')
    .anyOf([...new Set(targets.map((t) => t.cardId))])
    .each((e) => {
      if (e.kind === 'undo' && e.undoes) undone.add(e.undoes);
    });
  const live = targets.filter((t) => !undone.has(t.id));
  if (live.length === 0) return [];
  await appendEvents(
    ctx,
    live.map((t) => ({
      cardId: t.cardId,
      kind: 'undo' as const,
      undoes: t.id,
      mode: 'manual' as const,
    })),
    now,
  );
  return [...new Set(live.map((t) => t.cardId))];
}

export async function gradeCard(
  ctx: ActionContext,
  input: {
    wordId: string;
    direction: Direction;
    rating: Rating;
    mode: StudyMode;
    answerMs: number;
  },
  now: Date,
): Promise<CardState> {
  const cardId = cardIdOf(input.wordId, input.direction);
  await appendEvents(
    ctx,
    [
      {
        cardId,
        kind: 'review',
        rating: input.rating,
        mode: input.mode,
        answerMs: input.answerMs,
      },
    ],
    now,
  );
  return (await ctx.db.cards.get(cardId))!;
}

/** Practice reschedules a card only when it is due; otherwise the review is just logged. */
export async function practiceCard(
  ctx: ActionContext,
  input: Pick<ReviewLog, 'cardId' | 'mode' | 'answerMs'> & { rating: Rating },
  now: Date,
): Promise<void> {
  const card = await ctx.db.cards.get(input.cardId);
  const scheduled = card !== undefined && isDue(card, now);
  await appendEvents(ctx, [{ ...input, kind: 'review', scheduled }], now);
}

function wordEvents(
  wordId: string,
  kind: NewEvent['kind'],
  mode: StudyMode,
): NewEvent[] {
  return DIRECTIONS.map((d) => ({ cardId: cardIdOf(wordId, d), kind, mode }));
}

export function markWordKnown(
  ctx: ActionContext,
  wordId: string,
  mode: StudyMode,
  now: Date,
): Promise<string[]> {
  return appendEvents(ctx, wordEvents(wordId, 'mark-known', mode), now);
}

export function resetWord(
  ctx: ActionContext,
  wordId: string,
  now: Date,
): Promise<string[]> {
  return appendEvents(ctx, wordEvents(wordId, 'reset', 'manual'), now);
}

export function setWordSuspended(
  ctx: ActionContext,
  wordId: string,
  suspended: boolean,
  now: Date,
): Promise<string[]> {
  const kind = suspended ? 'suspend' : 'unsuspend';
  return appendEvents(ctx, wordEvents(wordId, kind, 'manual'), now);
}

/** Undoes the newest live action (all live events sharing the newest `at`). */
export async function undoLast(
  ctx: ActionContext,
  now: Date,
): Promise<string[]> {
  // Gather every undone id first: an undo event need not be newer than its target.
  const undone = new Set<string>();
  await ctx.db.events
    .filter((e) => e.kind === 'undo')
    .each((e) => {
      if (e.undoes) undone.add(e.undoes);
    });
  const targets: ReviewLog[] = [];
  let actionAt: string | undefined;
  await ctx.db.events
    .orderBy('at')
    .reverse()
    .until((e) => actionAt !== undefined && e.at !== actionAt)
    .each((e) => {
      if (e.kind !== 'undo' && !undone.has(e.id)) {
        actionAt ??= e.at;
        targets.push(e);
      }
    });
  if (targets.length === 0) return [];
  await appendEvents(
    ctx,
    targets.map((t) => ({
      cardId: t.cardId,
      kind: 'undo' as const,
      undoes: t.id,
      mode: 'manual' as const,
    })),
    now,
  );
  return [...new Set(targets.map((t) => t.cardId))];
}
