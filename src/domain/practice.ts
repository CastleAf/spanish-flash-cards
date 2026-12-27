import { cardIdOf } from './ids';
import type { QueueItem } from './session';
import type { Word } from './types';
import { wordStatus, type CardMap } from './words';

/** `size` random words as ES→EN cards, leaving out suspended ones. `random` returns [0, 1). */
export function practiceBatch(
  words: readonly Word[],
  cards: CardMap,
  random: () => number,
  size = 20,
): QueueItem[] {
  const pool = words.filter((w) => wordStatus(w, cards) !== 'suspended');
  const count = Math.min(size, pool.length);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, count).map((word) => ({
    cardId: cardIdOf(word.id, 'es-en'),
    word,
    direction: 'es-en',
    isNew: false, // practice never introduces a card
  }));
}
