import { cardIdOf } from './ids';
import type { QueueItem } from './session';
import type { Word } from './types';
import { wordStatus, type CardMap } from './words';

const BATCH = 20;

/**
 * Up to 20 random words as ES→EN cards, leaving out suspended ones. A word with
 * twice the `weight` is twice as likely to be drawn. `random` returns [0, 1).
 */
export function practiceBatch(
  words: readonly Word[],
  cards: CardMap,
  random: () => number,
  weight: (word: Word) => number = () => 1,
): QueueItem[] {
  return words
    .filter((w) => wordStatus(w, cards) !== 'suspended')
    .map((word) => ({ word, key: random() ** (1 / weight(word)) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, BATCH)
    .map(({ word }) => ({
      cardId: cardIdOf(word.id, 'es-en'),
      word,
      direction: 'es-en',
      isNew: false, // practice never introduces a card
    }));
}

/** Studied words only, weaker ones (shorter interval) more often; `skip` holds word ids to leave out. */
export function endlessBatch(
  words: readonly Word[],
  cards: CardMap,
  random: () => number,
  skip: ReadonlySet<string> = new Set(),
): QueueItem[] {
  return practiceBatch(
    words.filter((w) => !skip.has(w.id) && wordStatus(w, cards) !== 'new'),
    cards,
    random,
    (w) =>
      1 / Math.sqrt(1 + cards.get(cardIdOf(w.id, 'es-en'))!.fsrs.scheduledDays),
  );
}
