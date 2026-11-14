import type { Topic } from '../../pipeline/taxonomy.ts';
import { cardIdOf, parseCardId } from './ids';
import { liveEvents } from './replay';
import { cardStatus, type CardStatus } from './status';
import type { CardState, Direction, ReviewLog, Word } from './types';

export type CardMap = ReadonlyMap<string, CardState>;
export type StatusFilter = 'all' | 'new' | 'learning' | 'known' | 'leech';
export interface WordFilter {
  query: string;
  status: StatusFilter;
  level: Word['cefr'] | 'all';
  topic: Topic | 'all';
}
export const NO_FILTER: WordFilter = {
  query: '',
  status: 'all',
  level: 'all',
  topic: 'all',
};

export function wordStatus(word: Word, cards: CardMap): CardStatus {
  const card = cards.get(cardIdOf(word.id, 'es-en'));
  if (card?.suspended) return 'suspended';
  return cardStatus(card);
}

export function isLeech(word: Word, cards: CardMap): boolean {
  return (
    !!cards.get(cardIdOf(word.id, 'es-en'))?.leech ||
    !!cards.get(cardIdOf(word.id, 'en-es'))?.leech
  );
}

export function normalizeForSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesQuery(word: Word, query: string): boolean {
  const q = normalizeForSearch(query);
  if (!q) return true;
  const targets = [
    word.lemma,
    ...(word.article ? [`${word.article} ${word.lemma}`] : []),
    ...(word.forms?.fem ? [word.forms.fem] : []),
    ...word.en,
  ].map(normalizeForSearch);
  // A word starts the target or follows a space, slash, opening bracket or hyphen.
  const start = new RegExp(
    '(^|[\\s/(\\-])' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  );
  return targets.some((t) => start.test(t));
}

export function filterWords(
  words: readonly Word[],
  cards: CardMap,
  f: WordFilter,
): Word[] {
  return words
    .filter((w) => {
      if (!matchesQuery(w, f.query)) return false;
      if (f.level !== 'all' && w.cefr !== f.level) return false;
      if (f.topic !== 'all' && !w.topics.includes(f.topic)) return false;
      if (f.status === 'leech') return isLeech(w, cards);
      if (f.status !== 'all') return wordStatus(w, cards) === f.status;
      return true;
    })
    .sort((a, b) => a.freqRank - b.freqRank);
}

export type AnswerLabel =
  | 'Knew it'
  | 'Forgot'
  | 'Easy'
  | 'Marked known'
  | 'Reset'
  | 'Suspended'
  | 'Unsuspended';
export interface AnswerEntry {
  at: string;
  label: AnswerLabel;
  direction: Direction | 'both';
}

const RATING_LABEL = {
  again: 'Forgot',
  good: 'Knew it',
  easy: 'Easy',
} as const;
const KIND_LABEL = {
  'mark-known': 'Marked known',
  reset: 'Reset',
  suspend: 'Suspended',
  unsuspend: 'Unsuspended',
} as const;

export function recentAnswers(
  events: readonly ReviewLog[],
  limit = 10,
): AnswerEntry[] {
  const newestFirst = liveEvents(events).reverse();
  const out: AnswerEntry[] = [];
  const lastKind: (string | undefined)[] = [];
  for (const e of newestFirst) {
    const direction = parseCardId(e.cardId).direction;
    if (e.kind === 'review') {
      if (!e.rating) continue;
      out.push({ at: e.at, label: RATING_LABEL[e.rating], direction });
      lastKind.push('review');
      continue;
    }
    if (e.kind === 'undo') continue;
    const label = KIND_LABEL[e.kind];
    const prev = out[out.length - 1];
    if (prev && lastKind[out.length - 1] === e.kind && prev.at === e.at) {
      if (prev.direction !== direction) prev.direction = 'both';
      continue;
    }
    out.push({ at: e.at, label, direction });
    lastKind.push(e.kind);
  }
  return out.slice(0, limit);
}
