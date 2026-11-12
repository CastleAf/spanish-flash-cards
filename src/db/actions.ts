import { DIRECTIONS, cardIdOf } from '../domain/ids';
import { replayCard } from '../domain/replay';
import type { SchedulerPool } from '../domain/scheduler';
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
  Partial<Pick<ReviewLog, 'rating' | 'undoes' | 'answerMs'>>;

/** The only writer of `db.cards`: events and replayed cards commit together. */
export async function appendEvents(
  ctx: ActionContext,
  events: NewEvent[],
  now: Date,
): Promise<void> {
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
    scheduled: true,
  }));

  await db.transaction('rw', db.events, db.cards, async () => {
    await db.events.bulkAdd(rows);
    for (const cardId of cardIds) {
      const log = await db.events.where('cardId').equals(cardId).toArray();
      const card = replayCard(cardId, log, pool);
      if (card) await db.cards.put(card);
      else await db.cards.delete(cardId);
    }
  });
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
): Promise<void> {
  return appendEvents(ctx, wordEvents(wordId, 'mark-known', mode), now);
}

export function resetWord(
  ctx: ActionContext,
  wordId: string,
  now: Date,
): Promise<void> {
  return appendEvents(ctx, wordEvents(wordId, 'reset', 'manual'), now);
}

export function setWordSuspended(
  ctx: ActionContext,
  wordId: string,
  suspended: boolean,
  now: Date,
): Promise<void> {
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
