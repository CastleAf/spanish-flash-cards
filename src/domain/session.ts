import { cardIdOf, parseCardId, siblingOf } from './ids.ts';
import { liveEvents } from './replay.ts';
import type { Settings } from './settings.ts';
import { studyDayEnd, studyDayStart } from './studyDay.ts';
import type { CardState, Direction, ReviewLog, Word } from './types.ts';

export interface QueueItem {
  cardId: string;
  word: Word;
  direction: Direction;
  isNew: boolean;
}

export interface SessionCounts {
  reviews: number;
  newWords: number;
  production: number;
}

export interface DailySession {
  queue: QueueItem[];
  doneToday: number;
  newToday: number;
  counts: SessionCounts;
}

const NEW = 0;
const REVIEW = 2;

/** Due for review now: a Review card any time this study day, a (re)learning card once its step is up. */
export function isDue({ fsrs }: CardState, now: Date): boolean {
  if (fsrs.state === NEW) return false;
  return fsrs.state === REVIEW
    ? fsrs.dueAt < studyDayEnd(now)
    : fsrs.dueAt <= now;
}

const byDueThenId = (a: CardState, b: CardState): number =>
  a.fsrs.dueAt.getTime() - b.fsrs.dueAt.getTime() ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function buildDailySession(input: {
  words: readonly Word[];
  cards: readonly CardState[];
  todayEvents: readonly ReviewLog[];
  settings: Settings;
  now: Date;
}): DailySession {
  const { words, cards, todayEvents, settings, now } = input;
  const start = studyDayStart(now);
  const end = studyDayEnd(now);
  const startIso = start.toISOString();

  const reviewedToday = new Set(
    liveEvents(todayEvents)
      .filter((e) => e.kind === 'review' && e.scheduled && e.at >= startIso)
      .map((e) => e.cardId),
  );
  const introducedToday = (direction: Direction) =>
    cards.filter(
      (c) =>
        c.direction === direction &&
        c.introducedAt !== undefined &&
        c.introducedAt >= startIso,
    ).length;
  const newToday = introducedToday('es-en') + introducedToday('en-es');

  const wordById = new Map(words.map((w) => [w.id, w]));
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const usable = cards.filter((c) => !c.suspended && wordById.has(c.wordId));
  const isLearning = (c: CardState) =>
    c.fsrs.state !== NEW && c.fsrs.state !== REVIEW;

  let due = usable.filter((c) => isDue(c, now)).sort(byDueThenId);
  if (settings.maxReviews !== null) {
    // The cap counts Review-state cards only; (re)learning cards due now stay.
    const doneOld = [...reviewedToday].filter((id) => {
      const introducedAt = cardById.get(id)?.introducedAt;
      return introducedAt === undefined || introducedAt < startIso;
    }).length;
    const room = Math.max(0, settings.maxReviews - doneOld);
    due = [
      ...due.filter((c) => c.fsrs.state === REVIEW).slice(0, room),
      ...due.filter((c) => c.fsrs.state !== REVIEW),
    ].sort(byDueThenId);
  }

  const isNewCandidate = (wordId: string, direction: Direction): boolean => {
    const row = cardById.get(cardIdOf(wordId, direction));
    return row === undefined || (row.fsrs.state === NEW && !row.suspended);
  };
  const newCandidates: string[] = [];
  for (const word of [...words].sort((a, b) => a.freqRank - b.freqRank)) {
    if (isNewCandidate(word.id, 'es-en')) {
      newCandidates.push(cardIdOf(word.id, 'es-en'));
    }
    const forward = cardById.get(cardIdOf(word.id, 'es-en'));
    if (forward?.passedAt !== undefined && isNewCandidate(word.id, 'en-es')) {
      newCandidates.push(cardIdOf(word.id, 'en-es'));
    }
  }

  const later = usable
    .filter((c) => isLearning(c) && c.fsrs.dueAt > now && c.fsrs.dueAt < end)
    .sort(byDueThenId);

  const candidates = [
    ...due.map((c) => ({ cardId: c.id, isNew: false })),
    ...newCandidates.map((cardId) => ({ cardId, isNew: true })),
    ...later.map((c) => ({ cardId: c.id, isNew: false })),
  ];

  const queue: QueueItem[] = [];
  const kept = new Set<string>();
  const newBudget: Record<Direction, number> = {
    'es-en': Math.max(0, settings.newPerDay - introducedToday('es-en')),
    'en-es': Math.max(0, settings.newPerDay - introducedToday('en-es')),
  };
  for (const { cardId, isNew } of candidates) {
    const sibling = siblingOf(cardId);
    if (reviewedToday.has(sibling) || kept.has(sibling) || kept.has(cardId)) {
      continue;
    }
    const { wordId, direction } = parseCardId(cardId);
    if (isNew && newBudget[direction] === 0) continue;
    const word = wordById.get(wordId);
    if (word === undefined) continue;
    if (isNew) newBudget[direction]--;
    kept.add(cardId);
    queue.push({ cardId, word, direction, isNew });
  }

  const counts: SessionCounts = {
    reviews: queue.filter((q) => !q.isNew).length,
    newWords: queue.filter((q) => q.isNew && q.direction === 'es-en').length,
    production: queue.filter((q) => q.isNew && q.direction === 'en-es').length,
  };
  return { queue, doneToday: reviewedToday.size, newToday, counts };
}
