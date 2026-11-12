import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test('audio clips play from the cache offline, including range requests', async ({
  page,
  context,
}) => {
  await page.goto('/audio-check.html');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const play = page.getByRole('button', { name: /^Play / });
  await expect(play).toHaveCount(8);

  await page.getByRole('button', { name: 'Cache all' }).click();
  await expect(page.locator('#summary')).toHaveText('8/8 cached');

  await context.setOffline(true);
  await page.reload();
  await expect(play).toHaveCount(8);
  await expect(page.locator('#summary')).toHaveText('8/8 cached');

  const result = await page.evaluate(async () => {
    const url =
      document.querySelector<HTMLButtonElement>('button[data-src]')!.dataset
        .src!;
    const full = await fetch(url);
    const part = await fetch(url, { headers: { Range: 'bytes=0-1' } });
    return {
      fullStatus: full.status,
      partStatus: part.status,
      partBytes: (await part.arrayBuffer()).byteLength,
    };
  });
  expect(result).toEqual({ fullStatus: 200, partStatus: 206, partBytes: 2 });

  if (!process.env.E2E_BASE_URL) {
    const sw = readFileSync('dist/sw.js', 'utf8');
    expect(sw).toMatch(/cacheName:\s*"audio"/);
    expect(sw).toMatch(/RangeRequestsPlugin/);
    expect(sw).toMatch(/"content-type":\s*"audio\/mpeg"/);
  }
});

test('a cached clip starts playing within the tap, and play errors are shown', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as {
      slowCaches: boolean;
      playCalls: number[];
      playError: string | null;
      lastClick: number;
    };
    document.addEventListener(
      'click',
      () => (w.lastClick = performance.now()),
      true,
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
  await page.goto('/audio-check.html');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.getByRole('button', { name: 'Cache all' }).click();
  await expect(page.locator('#summary')).toHaveText('8/8 cached');

  const first = page.getByRole('button', { name: /^Play / }).first();
  await page.evaluate(() => {
    (window as unknown as { slowCaches: boolean }).slowCaches = true;
  });
  await first.click();
  const { calls, lastClick } = await page.evaluate(() => {
    const w = window as unknown as { playCalls: number[]; lastClick: number };
    return { calls: w.playCalls, lastClick: w.lastClick };
  });
  expect(calls).toHaveLength(1);
  // Synchronous play() is ~0 ms after the click; awaiting the slowed cache
  // would take at least 1,000 ms.
  expect(calls[0]! - lastClick).toBeLessThan(200);

  await page.evaluate(() => {
    (window as unknown as { playError: string }).playError = 'NotAllowedError';
  });
  await first.click();
  await expect(page.locator('li').first().locator('[data-status]')).toHaveText(
    /NotAllowedError/,
  );
});
