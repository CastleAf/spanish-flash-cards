import { expect, it, vi } from 'vitest';
import { ensurePersistentStorage } from './persistence';

it('ensurePersistentStorage asks once and reports the result; missing APIs → false', async () => {
  const persist = vi.fn(() => Promise.resolve(true));
  const persisted = vi.fn(() => Promise.resolve(false));
  expect(await ensurePersistentStorage({ persisted, persist })).toBe(true);
  expect(persist).toHaveBeenCalledTimes(1);

  persist.mockClear();
  const already = { persisted: () => Promise.resolve(true), persist };
  expect(await ensurePersistentStorage(already)).toBe(true);
  expect(persist).not.toHaveBeenCalled();

  const denied = {
    persisted: () => Promise.resolve(false),
    persist: () => Promise.resolve(false),
  };
  expect(await ensurePersistentStorage(denied)).toBe(false);

  const throws = {
    persisted: () => Promise.reject(new Error('no')),
    persist,
  };
  expect(await ensurePersistentStorage(throws)).toBe(false);
  expect(await ensurePersistentStorage(undefined)).toBe(false);
  expect(await ensurePersistentStorage({} as unknown as StorageManager)).toBe(
    false,
  );
});
