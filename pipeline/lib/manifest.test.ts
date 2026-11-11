import { downloadedAtFor } from './manifest.ts';

const now = new Date('2026-11-12T10:00:00.000Z');
const mtime = new Date('2026-11-01T08:00:00.000Z');

test('a fresh download is stamped with the current time', () => {
  expect(
    downloadedAtFor({
      downloaded: true,
      previous: '2026-10-01T00:00:00.000Z',
      mtime,
      now,
    }),
  ).toBe('2026-11-12T10:00:00.000Z');
});

test('a skipped file keeps its previous manifest timestamp', () => {
  expect(
    downloadedAtFor({
      downloaded: false,
      previous: '2026-10-01T00:00:00.000Z',
      mtime,
      now,
    }),
  ).toBe('2026-10-01T00:00:00.000Z');
});

test('a skipped file with no previous entry falls back to its mtime', () => {
  expect(
    downloadedAtFor({ downloaded: false, previous: undefined, mtime, now }),
  ).toBe('2026-11-01T08:00:00.000Z');
});
