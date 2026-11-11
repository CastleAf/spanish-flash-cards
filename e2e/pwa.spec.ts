import { test, expect } from '@playwright/test';

test('serves an installable web app manifest', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).not.toBeNull();
  const res = await request.get(href!);
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m).toMatchObject({
    name: 'Spanish Flash Cards',
    short_name: 'Flashcards',
    display: 'standalone',
    start_url: '/',
    scope: '/',
    lang: 'en',
  });
  const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(
    m.icons.some((i: { purpose?: string }) => i.purpose === 'maskable'),
  ).toBe(true);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    'href',
    /180x180/,
  );
});
