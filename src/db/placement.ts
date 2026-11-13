import { placementBatch } from '../domain/placement';
import type { Word } from '../domain/types';
import type { AppDb } from './db';

export async function loadPlacementBatch(
  db: AppDb,
  words: readonly Word[],
  size?: number,
): Promise<Word[]> {
  return placementBatch(words, await db.cards.toArray(), size);
}
