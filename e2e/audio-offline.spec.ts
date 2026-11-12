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
  }
});
