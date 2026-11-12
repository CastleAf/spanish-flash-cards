import { buildDailySession, type DailySession } from '../domain/session';
import { studyDayStart } from '../domain/studyDay';
import type { Word } from '../domain/types';
import { getSettings, type AppDb } from './db';

export async function loadDailySession(
  db: AppDb,
  words: readonly Word[],
  now: Date,
): Promise<DailySession> {
  const [cards, todayEvents, settings] = await db.transaction(
    'r',
    db.cards,
    db.events,
    db.meta,
    () =>
      Promise.all([
        db.cards.toArray(),
        db.events
          .where('at')
          .aboveOrEqual(studyDayStart(now).toISOString())
          .toArray(),
        getSettings(db),
      ]),
  );
  return buildDailySession({ words, cards, todayEvents, settings, now });
}
