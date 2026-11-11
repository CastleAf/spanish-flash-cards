import { test, expect } from '@playwright/test';

test('document is set up for iOS standalone', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  );
  await expect(
    page.getByRole('heading', { level: 1, name: 'Spanish Flash Cards' }),
  ).toBeVisible();
});

test('uses self-hosted Manrope and never calls Google Fonts', async ({
  page,
}) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (/fonts\.(googleapis|gstatic)\.com/.test(r.url()))
      external.push(r.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS(
    'font-family',
    /^"?Manrope Variable"?/,
  );
  expect(
    await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('700 16px "Manrope Variable"', 'ñ¿á');
    }),
  ).toBe(true);
  expect(external).toEqual([]);
});

test.describe('smallest iPhone width', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test('has no horizontal scroll', async ({ page }) => {
    await page.goto('/');
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
