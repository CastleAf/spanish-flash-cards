import { createAudioPlayer, type AudioPlayer } from '../audio/player';
import { loadWords } from '../data/words';
import type { ActionContext } from '../db/actions';
import { createDb, getDeviceId, getSettings, type AppDb } from '../db/db';
import { createSchedulerPool } from '../domain/scheduler';
import type { Settings } from '../domain/settings';
import type { Word } from '../domain/types';

export interface AppData {
  db: AppDb;
  words: Word[];
  settings: Settings;
  ctx: ActionContext;
  player: AudioPlayer;
}

export async function openAppData(): Promise<AppData> {
  const db = createDb('sfc');
  const deviceId = await getDeviceId(db);
  const settings = await getSettings(db);
  const pool = createSchedulerPool();
  await pool.ensure([settings.retention]);
  const words = await loadWords();
  // Created now so its start-up cache scan finishes well before the first tap.
  const player = createAudioPlayer();
  return {
    db,
    words,
    settings,
    ctx: { db, pool, deviceId, retention: settings.retention },
    player,
  };
}
