import { cardIdOf } from '../domain/ids';
import type { CardState, ReviewLog } from '../domain/types';
import type { AppDb } from './db';

export async function loadCardMap(db: AppDb): Promise<Map<string, CardState>> {
  const cards = await db.cards.toArray();
  return new Map(cards.map((c) => [c.id, c]));
}

export interface WordDetailData {
  esEn?: CardState;
  enEs?: CardState;
  events: ReviewLog[];
}

export function loadWordDetail(
  db: AppDb,
  wordId: string,
): Promise<WordDetailData> {
  const esEnId = cardIdOf(wordId, 'es-en');
  const enEsId = cardIdOf(wordId, 'en-es');
  return db.transaction('r', db.cards, db.events, async () => {
    const [esEn, enEs, events] = await Promise.all([
      db.cards.get(esEnId),
      db.cards.get(enEsId),
      db.events.where('cardId').anyOf(esEnId, enEsId).sortBy('at'),
    ]);
    return { esEn, enEs, events };
  });
}
