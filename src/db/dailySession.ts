import { buildDailySession, type DailySession } from '../domain/session';
import {
  todayStats,
  tomorrowPreview,
  type TodayStats,
  type TomorrowPreview,
} from '../domain/stats';
import { studyDayStart } from '../domain/studyDay';
import type { Word } from '../domain/types';
import { isBackupDue } from './backup';
import { getSettings, type AppDb } from './db';

function readState(db: AppDb, now: Date) {
  return db.transaction('r', db.cards, db.events, db.meta, () =>
    Promise.all([
      db.cards.toArray(),
      db.events
        .where('at')
        .aboveOrEqual(studyDayStart(now).toISOString())
        .toArray(),
      getSettings(db),
    ]),
  );
}

export async function loadDailySession(
  db: AppDb,
  words: readonly Word[],
  now: Date,
): Promise<DailySession> {
  const [cards, todayEvents, settings] = await readState(db, now);
  return buildDailySession({ words, cards, todayEvents, settings, now });
}

export interface TodaySummary {
  session: DailySession;
  stats: TodayStats;
  tomorrow: TomorrowPreview;
  backupDue: boolean;
}

export async function loadTodaySummary(
  db: AppDb,
  words: readonly Word[],
  now: Date,
): Promise<TodaySummary> {
  const [cards, todayEvents, settings] = await readState(db, now);
  return {
    session: buildDailySession({ words, cards, todayEvents, settings, now }),
    stats: todayStats({ cards, todayEvents, now }),
    tomorrow: tomorrowPreview({ words, cards, settings, now }),
    backupDue: await isBackupDue(db, now),
  };
}
