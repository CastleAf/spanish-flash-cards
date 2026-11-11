import { test, expect } from '@playwright/test';

test('works offline after the first visit, including deep links and the manifest', async ({
  page,
  context,
}) => {
  const heading = page.getByRole('heading', {
    level: 1,
    name: 'Spanish Flash Cards',
  });
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  const reload = await page.reload();
  expect(reload?.fromServiceWorker()).toBe(true);
  await expect(heading).toBeVisible();

  await page.goto('/some/deep/link');
  await expect(heading).toBeVisible();

  expect(
    await page.evaluate(async () => (await fetch('/manifest.webmanifest')).ok),
  ).toBe(true);

  expect(
    await page.evaluate(
      async () =>
        (await document.fonts.load('700 16px "Manrope Variable"', 'ñ¿á'))
          .length,
    ),
  ).toBeGreaterThan(0);
});
