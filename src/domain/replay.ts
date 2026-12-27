import { LEECH_LAPSES, MARK_KNOWN_DAYS } from './constants';
import { parseCardId } from './ids';
import { toGrade, type SchedulerPool } from './scheduler';
import type { CardState, ReviewLog } from './types';

const DAY_MS = 86_400_000;

/** Drops undo events and the events they undo; sorted by (at, id). */
export function liveEvents(events: readonly ReviewLog[]): ReviewLog[] {
  const undone = new Set<string>();
  for (const e of events) {
    if (e.kind === 'undo' && e.undoes) undone.add(e.undoes);
  }
  return events
    .filter((e) => e.kind !== 'undo' && !undone.has(e.id))
    .sort((a, b) =>
      a.at < b.at
        ? -1
        : a.at > b.at
          ? 1
          : a.id < b.id
            ? -1
            : a.id > b.id
              ? 1
              : 0,
    );
}

export function replayCard(
  cardId: string,
  events: readonly ReviewLog[],
  pool: SchedulerPool,
): CardState | undefined {
  // Free practice never touches a card, so on its own it creates no row either.
  const live = liveEvents(events).filter(
    (e) => e.kind !== 'review' || e.scheduled,
  );
  const first = live[0];
  if (!first) return undefined;

  const { wordId, direction } = parseCardId(cardId);
  const fresh = (e: ReviewLog) =>
    pool.get(e.retention).newCard({ now: new Date(e.at), cardId });

  const state: CardState = {
    id: cardId,
    wordId,
    direction,
    fsrs: fresh(first),
    suspended: false,
    markedKnown: false,
    leech: false,
  };

  for (const e of live) {
    const now = new Date(e.at);
    const review = (grade: 1 | 3 | 4) => {
      state.fsrs = pool
        .get(e.retention)
        .review({ card: state.fsrs, grade, now }).card;
    };
    switch (e.kind) {
      case 'review': {
        if (!e.rating) break;
        const wasNew = state.fsrs.state === 0;
        review(toGrade(e.rating));
        if (wasNew) state.introducedAt ??= e.at;
        if (e.rating === 'again') state.markedKnown = false;
        else state.passedAt ??= e.at;
        break;
      }
      case 'mark-known': {
        review(4);
        state.fsrs = {
          ...state.fsrs,
          dueAt: new Date(now.getTime() + MARK_KNOWN_DAYS * DAY_MS),
          scheduledDays: MARK_KNOWN_DAYS,
        };
        state.markedKnown = true;
        state.passedAt ??= e.at;
        break;
      }
      case 'reset': {
        state.fsrs = fresh(e);
        state.markedKnown = false;
        state.introducedAt = undefined;
        state.passedAt = undefined;
        break;
      }
      case 'suspend':
        state.suspended = true;
        break;
      case 'unsuspend':
        state.suspended = false;
        break;
    }
  }

  state.leech = state.fsrs.lapses >= LEECH_LAPSES;
  return state;
}
