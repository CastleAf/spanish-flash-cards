import type { Direction } from './types.ts';

export const DIRECTIONS: readonly Direction[] = ['es-en', 'en-es'];

export function cardIdOf(wordId: string, direction: Direction): string {
  return `${wordId}:${direction}`;
}

export function parseCardId(cardId: string): {
  wordId: string;
  direction: Direction;
} {
  const sep = cardId.lastIndexOf(':');
  const wordId = cardId.slice(0, sep);
  const direction = cardId.slice(sep + 1);
  if (sep <= 0 || !DIRECTIONS.includes(direction as Direction)) {
    throw new Error(`Invalid card id: ${cardId}`);
  }
  return { wordId, direction: direction as Direction };
}

export function siblingOf(cardId: string): string {
  const { wordId, direction } = parseCardId(cardId);
  return cardIdOf(wordId, direction === 'es-en' ? 'en-es' : 'es-en');
}
