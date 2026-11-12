import { cardIdOf } from './ids.ts';
import type { CardState, Word } from './types.ts';

export function placementBatch(
  words: readonly Word[],
  cards: readonly CardState[],
  size = 50,
): Word[] {
  const hasRow = new Set(cards.map((c) => c.id));
  return words
    .filter(
      (w) =>
        !hasRow.has(cardIdOf(w.id, 'es-en')) &&
        !hasRow.has(cardIdOf(w.id, 'en-es')),
    )
    .sort((a, b) => a.freqRank - b.freqRank)
    .slice(0, size);
}
