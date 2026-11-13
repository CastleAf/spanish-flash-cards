import { expect, it, vi } from 'vitest';
import { makeWord } from '../test/fixtures';
import type { AudioPlayer } from './player';
import { allClipUrls, saveAllClips } from './saveAll';

const urls = ['/audio/a.mp3', '/audio/b.mp3', '/audio/c.mp3', '/audio/d.mp3'];
const run = (signal = new AbortController().signal) => ({
  onProgress: () => {},
  signal,
});

function fakePlayer(
  ensure: (u: string) => Promise<boolean>,
  cached: string[] = [],
): AudioPlayer {
  return {
    ensureCached: vi.fn(ensure),
    isCached: (u: string) => cached.includes(u),
    cachedCount: (us: readonly string[]) =>
      us.filter((u) => cached.includes(u)).length,
    play: vi.fn(),
    prefetch: vi.fn(),
    unlock: vi.fn(),
  } as unknown as AudioPlayer;
}

it('allClipUrls lists word and example clips once each', () => {
  const words = [
    makeWord('a', 1, { audio: { word: 'x.mp3', example: 'y.mp3' } }),
    makeWord('b', 2, { audio: { word: 'x.mp3', example: 'z.mp3' } }),
    makeWord('c', 3),
  ];
  expect(allClipUrls(words)).toEqual([
    '/audio/x.mp3',
    '/audio/y.mp3',
    '/audio/z.mp3',
  ]);
});

it('saveAllClips counts up, skips cached clips, stops on failure, and cancels', async () => {
  // counts up, and skips the cached clip without fetching
  const progress: number[] = [];
  const p1 = fakePlayer(() => Promise.resolve(true), ['/audio/a.mp3']);
  const r1 = await saveAllClips(p1, urls, {
    onProgress: (n) => progress.push(n),
    signal: new AbortController().signal,
  });
  expect(r1).toEqual({ status: 'done', saved: 4, total: 4 });
  expect(p1.ensureCached).toHaveBeenCalledTimes(3);
  expect(p1.ensureCached).not.toHaveBeenCalledWith('/audio/a.mp3');
  expect(progress.at(-1)).toBe(4);
  expect(progress).toEqual([...progress].sort((a, b) => a - b));

  // never more than 3 at once
  let live = 0;
  let peak = 0;
  const many = Array.from({ length: 12 }, (_, i) => `/audio/${i}.mp3`);
  await saveAllClips(
    fakePlayer(async () => {
      peak = Math.max(peak, ++live);
      await new Promise((r) => setTimeout(r, 0));
      live--;
      return true;
    }),
    many,
    run(),
  );
  expect(peak).toBe(3);

  // a false stops the run as failed
  const r2 = await saveAllClips(
    fakePlayer((u) => Promise.resolve(u !== '/audio/c.mp3')),
    urls,
    run(),
  );
  expect(r2.status).toBe('failed');
  expect(r2.saved).toBeLessThan(4);

  // a throw also fails
  const r3 = await saveAllClips(
    fakePlayer(() => Promise.reject(new Error('x'))),
    urls,
    run(),
  );
  expect(r3.status).toBe('failed');

  // an abort cancels
  const ac = new AbortController();
  const r4 = await saveAllClips(
    fakePlayer(async () => {
      ac.abort();
      return true;
    }),
    many,
    run(ac.signal),
  );
  expect(r4.status).toBe('cancelled');
  expect(r4.saved).toBeLessThan(12);
});
