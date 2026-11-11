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

  expect(m).toMatchObject({
    theme_color: '#3D5C93',
    background_color: '#F5F6F8',
  });
  const iconUrls: string[] = [
    ...m.icons.map((i: { src: string }) => i.src),
    (await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'))!,
  ];
  for (const src of iconUrls) {
    const icon = await request.get(new URL(src, page.url()).toString());
    expect(icon.status(), src).toBe(200);
    expect(icon.headers()['content-type'], src).toContain('image/png');
  }
});
