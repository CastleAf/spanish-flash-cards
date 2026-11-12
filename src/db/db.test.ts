// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../domain/settings';
import {
  createDb,
  getDeviceId,
  getSettings,
  saveSettings,
  type AppDb,
} from './db';

let db: AppDb;
beforeEach(() => {
  db = createDb(`t-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await db.delete();
});

describe('db', () => {
  it('device id is created once', async () => {
    expect(await getDeviceId(db)).toBe(await getDeviceId(db));
  });

  it('settings default, save a patch, and normalise', async () => {
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
    expect(await saveSettings(db, { newPerDay: 99 })).toMatchObject({
      newPerDay: 50,
    });
    expect((await getSettings(db)).newPerDay).toBe(50);
  });

  it('a patch keeps the other saved settings', async () => {
    await saveSettings(db, { autoplay: false });
    await saveSettings(db, { newPerDay: 5 });
    expect(await getSettings(db)).toMatchObject({
      autoplay: false,
      newPerDay: 5,
    });
  });
});
