import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test('after one online review, the app reloads offline and plays a cached clip', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.getByRole('button', { name: /Start review/ }).click();
  await expect(page.getByText('Tap to reveal')).toBeVisible();
  await page.waitForFunction(
    async () => (await (await caches.open('audio')).keys()).length >= 2,
  );
  const cachedUrl = await page.evaluate(
    async () => (await (await caches.open('audio')).keys())[0]!.url,
  );

  await page.getByRole('button', { name: 'End session' }).click();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await page.getByRole('button', { name: /Start review/ }).click();
  await expect(page.getByText('Tap to reveal')).toBeVisible();

  const result = await page.evaluate(async (url) => {
    const full = await fetch(url);
    const part = await fetch(url, { headers: { Range: 'bytes=0-1' } });
    return {
      fullStatus: full.status,
      partStatus: part.status,
      partBytes: (await part.arrayBuffer()).byteLength,
    };
  }, cachedUrl);
  expect(result).toEqual({ fullStatus: 200, partStatus: 206, partBytes: 2 });

  if (!process.env.E2E_BASE_URL) {
    const sw = readFileSync('dist/sw.js', 'utf8');
    expect(sw).toMatch(/cacheName:\s*"audio"/);
    expect(sw).toMatch(/RangeRequestsPlugin/);
    expect(sw).toMatch(/"content-type":\s*"audio\/mpeg"/);
  }
});

test('a cached clip plays within the tap, and play errors are shown', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as {
      slowCaches: boolean;
      playCalls: number[];
      playError: string | null;
      lastTap: number;
    };
    // The speaker plays on pointerup; `click` fires after play() has run, so time from pointerdown.
    document.addEventListener(
      'pointerdown',
      () => (w.lastTap = performance.now()),
      { capture: true },
    );
    w.slowCaches = false;
    w.playCalls = [];
    w.playError = null;
    const open = CacheStorage.prototype.open;
    CacheStorage.prototype.open = async function (name: string) {
      if (w.slowCaches) await new Promise((r) => setTimeout(r, 1000));
      return open.call(this, name);
    };
    HTMLMediaElement.prototype.play = function () {
      w.playCalls.push(performance.now());
      return w.playError
        ? Promise.reject(new DOMException('blocked', w.playError))
        : Promise.resolve();
    };
  });
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.getByRole('button', { name: /Start review/ }).click();
  await expect(page.getByText('Tap to reveal')).toBeVisible();
  await page.waitForFunction(
    async () => (await (await caches.open('audio')).keys()).length >= 2,
  );

  const speaker = page.getByRole('button', { name: 'Play pronunciation' });
  const playCalls = () =>
    page.evaluate(
      () => (window as unknown as { playCalls: number[] }).playCalls.length,
    );
  // Warm up: the first tap caches this clip (play follows the cache write).
  await speaker.click();
  await expect.poll(playCalls).toBeGreaterThan(0);

  await page.evaluate(() => {
    const w = window as unknown as { slowCaches: boolean; playCalls: number[] };
    w.slowCaches = true;
    w.playCalls = [];
  });
  await speaker.click();
  const { calls, lastTap } = await page.evaluate(() => {
    const w = window as unknown as { playCalls: number[]; lastTap: number };
    return { calls: w.playCalls, lastTap: w.lastTap };
  });
  expect(calls).toHaveLength(1);
  // A cached clip's play() runs within the tap (~0 ms after pointerdown); awaiting the slowed cache
  // would take at least 1,000 ms.
  expect(calls[0]! - lastTap).toBeLessThan(200);

  await page.evaluate(() => {
    (window as unknown as { playError: string }).playError = 'NotAllowedError';
  });
  await speaker.click();
  await expect(page.getByText('Audio unavailable')).toBeVisible();
});
