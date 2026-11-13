import 'fake-indexeddb/auto';
import { vi } from 'vitest';
import type { AppData } from '../app/appData';
import type { AudioPlayer } from '../audio/player';
import { createDb, getDeviceId, saveSettings } from '../db/db';
import { createSchedulerPool } from '../domain/scheduler';
import type { Settings } from '../domain/settings';
import type { Word } from '../domain/types';
import { makeWord } from './fixtures';

const defaultWords = (): Word[] =>
  Array.from({ length: 30 }, (_, i) =>
    makeWord(`palabra${i + 1}`, i + 1, {
      audio: { word: `w${i + 1}.mp3`, example: `e${i + 1}.mp3` },
    }),
  );

export async function testAppData(
  opts: {
    words?: Word[];
    settings?: Partial<Settings>;
    player?: AudioPlayer;
  } = {},
): Promise<AppData> {
  const db = createDb(`t-${crypto.randomUUID()}`);
  const settings = await saveSettings(db, opts.settings ?? {});
  const pool = createSchedulerPool();
  await pool.ensure([settings.retention]);
  const deviceId = await getDeviceId(db);
  return {
    db,
    words: opts.words ?? defaultWords(),
    settings,
    ctx: { db, pool, deviceId, retention: settings.retention },
    player: opts.player ?? {
      ensureCached: vi.fn(() => Promise.resolve(true)),
      play: vi.fn(() => Promise.resolve()),
      prefetch: vi.fn(),
      isCached: vi.fn(() => false),
      cachedCount: vi.fn(() => 0),
      unlock: vi.fn(),
    },
  };
}
