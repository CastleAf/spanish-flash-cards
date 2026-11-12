import { Dexie, type EntityTable } from 'dexie';
import { normalizeSettings, type Settings } from '../domain/settings';
import type { CardState, ReviewLog } from '../domain/types';

export interface MetaRow {
  key: string;
  value: unknown;
}

export type AppDb = Dexie & {
  cards: EntityTable<CardState, 'id'>;
  events: EntityTable<ReviewLog, 'id'>;
  meta: EntityTable<MetaRow, 'key'>;
};

export function createDb(name = 'sfc'): AppDb {
  const db = new Dexie(name) as AppDb;
  db.version(1).stores({
    cards: 'id, wordId',
    events: 'id, cardId, at',
    meta: 'key',
  });
  return db;
}

export function getDeviceId(db: AppDb): Promise<string> {
  return db.transaction('rw', db.meta, async () => {
    const row = await db.meta.get('deviceId');
    if (typeof row?.value === 'string') return row.value;
    const value = crypto.randomUUID();
    await db.meta.put({ key: 'deviceId', value });
    return value;
  });
}

export async function getSettings(db: AppDb): Promise<Settings> {
  return normalizeSettings((await db.meta.get('settings'))?.value);
}

export function saveSettings(
  db: AppDb,
  patch: Partial<Settings>,
): Promise<Settings> {
  return db.transaction('rw', db.meta, async () => {
    const value = normalizeSettings({ ...(await getSettings(db)), ...patch });
    await db.meta.put({ key: 'settings', value });
    return value;
  });
}
