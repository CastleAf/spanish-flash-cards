import { cardIdOf } from '../domain/ids';
import type {
  CardState,
  Direction,
  EventKind,
  ReviewLog,
  Word,
} from '../domain/types';

export function makeWord(
  lemma: string,
  freqRank: number,
  overrides: Partial<Word> = {},
): Word {
  return {
    id: `${lemma}-n`,
    lemma,
    pos: 'noun',
    en: [`${lemma}-en`],
    cefr: 'A1',
    topics: ['people'],
    freqRank,
    example: { es: `${lemma} ejemplo`, en: `${lemma} example` },
    variant: 'es-ES',
    dataVersion: 1,
    ...overrides,
  } as Word;
}

export function makeEvent(
  cardId: string,
  kind: EventKind,
  at: string,
  overrides: Partial<ReviewLog> = {},
): ReviewLog {
  return {
    id: `${cardId}@${at}`,
    cardId,
    kind,
    mode: 'daily',
    scheduled: true,
    retention: 0.9,
    answerMs: 0,
    at,
    deviceId: 'test',
    ...overrides,
  };
}

export function makeCard(opts: {
  wordId: string;
  direction?: Direction;
  state: 0 | 1 | 2 | 3;
  dueAt: Date;
  scheduledDays?: number;
  suspended?: boolean;
  markedKnown?: boolean;
  introducedAt?: string;
  passedAt?: string;
}): CardState {
  const direction = opts.direction ?? 'es-en';
  const id = cardIdOf(opts.wordId, direction);
  const isNew = opts.state === 0;
  return {
    id,
    wordId: opts.wordId,
    direction,
    fsrs: {
      stability: isNew ? 0 : 1,
      stabilityFast: isNew ? 0 : 1,
      difficulty: isNew ? 0 : 5,
      state: opts.state,
      scheduleStatus: isNew ? 'new' : opts.state === 2 ? 'review' : 'learning',
      dueAt: opts.dueAt,
      lastReviewAt: isNew ? null : opts.dueAt,
      cardId: id,
      reps: isNew ? 0 : 1,
      lapses: 0,
      scheduledDays: opts.scheduledDays ?? 0,
      learningStep: 0,
    },
    suspended: opts.suspended ?? false,
    markedKnown: opts.markedKnown ?? false,
    leech: false,
    introducedAt: opts.introducedAt,
    passedAt: opts.passedAt,
  } as CardState;
}
