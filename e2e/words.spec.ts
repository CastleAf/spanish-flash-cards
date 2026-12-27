import { test, expect } from '@playwright/test';

const tabs = (page: import('@playwright/test').Page) =>
  page.getByRole('navigation', { name: 'Main' });

/** True when the point just inside the element's top edge hits the element itself. */
const topIsUncovered = (loc: import('@playwright/test').Locator) =>
  loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 3);
    return !!hit && el.contains(hit);
  });

test('the header bubble covers neither the Words filter chips nor the first Settings card', async ({
  page,
}) => {
  await page.goto('/words');
  for (const name of ['All', 'New', 'Learning', 'Known'])
    expect(
      await topIsUncovered(
        page
          .getByRole('group', { name: 'Status' })
          .getByRole('button', { name, exact: true }),
      ),
      name,
    ).toBe(true);

  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  expect(await topIsUncovered(page.getByText('New words per day'))).toBe(true);
  expect(
    await topIsUncovered(page.getByRole('heading', { name: 'Study' })),
  ).toBe(true);
});

test('the tab bar is docked to the bottom edge, full width', async ({
  page,
}) => {
  await page.goto('/words');
  // The loading screen has its own tab bar; measure the loaded one.
  await page.locator('main a[href^="/words/"]').first().waitFor();
  const box = await tabs(page).boundingBox();
  const vp = page.viewportSize()!;
  expect(box!.x).toBe(0);
  expect(box!.width).toBe(vp.width);
  expect(Math.round(box!.y + box!.height)).toBe(vp.height);
});

test('tabs move between Today, Words and Settings', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await tabs(page).getByRole('link', { name: 'Words' }).click();
  await expect(page).toHaveURL(/\/words$/);
  await expect(page.getByRole('heading', { name: 'Words' })).toBeVisible();
  await tabs(page).getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await tabs(page).getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
});

test('search "cancion" opens canción; Back restores the search', async ({
  page,
}) => {
  await page.goto('/words');
  const search = page.getByRole('searchbox', { name: 'Search words' });
  await search.fill('cancion');
  await expect(page).toHaveURL(/[?&]q=cancion/);
  await page.getByRole('link', { name: /canción/ }).click();
  await expect(page).toHaveURL(/\/words\/canción-n|\/words\/canci%C3%B3n-n/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'canción',
  );
  await page.getByRole('link', { name: 'Back to words' }).click();
  await expect(page).toHaveURL(/\/words\?.*q=cancion/);
  await expect(search).toHaveValue('cancion');
});

test('fast typing and a mid-word edit keep every character and the caret', async ({
  page,
}) => {
  await page.goto('/words');
  await page.locator('main a[href^="/words/"]').first().waitFor();
  const search = page.getByRole('searchbox', { name: 'Search words' });
  await search.click();
  await search.pressSequentially('cancon', { delay: 0 });
  await search.press('ArrowLeft');
  await search.press('ArrowLeft');
  await search.press('i');
  await expect(search).toHaveValue('cancion');
  await expect(page.getByRole('link', { name: /canción/ })).toBeVisible();
  await expect(page).toHaveURL(/[?&]q=cancion/);
});

test('Back from a word restores the list scroll position', async ({ page }) => {
  await page.goto('/words');
  const rows = page.locator('main a[href^="/words/"]');
  await rows.first().waitFor();
  // Past the first page of rows, which render as you scroll.
  await expect
    .poll(() =>
      page.evaluate(() => {
        window.scrollTo(0, 20_000);
        return window.scrollY;
      }),
    )
    .toBe(20_000);
  const saved = await page.evaluate(() => window.scrollY);
  // The first row fully inside the viewport, below the fold of the page.
  const index = await page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>('main a[href^="/words/"]'),
    ].findIndex((a) => a.getBoundingClientRect().top > 100),
  );
  await rows.nth(index).click();
  await expect(page.getByTestId('progress-row').first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Words' })).toBeVisible();
  await expect
    .poll(async () =>
      Math.abs((await page.evaluate(() => window.scrollY)) - saved),
    )
    .toBeLessThanOrEqual(50);
});

test('mark known on the detail page, then Undo', async ({ page }) => {
  await page.goto('/words');
  await page.locator('main a[href^="/words/"]').first().click();
  const first = page.getByTestId('progress-row').first();
  await expect(first).toContainText('Not started');
  await page.getByRole('button', { name: 'Mark known' }).click();
  await expect(page.getByRole('status')).toContainText('Marked as known.');
  await expect(first).not.toContainText('Not started');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(first).toContainText('Not started');
});

test.describe('smallest iPhone width', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  const noXScroll = (page: import('@playwright/test').Page) =>
    page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );

  test('no horizontal scroll at 320 px on Words, a word detail and Settings; the tab bar never covers the last row', async ({
    page,
  }) => {
    await page.goto('/words');
    await expect(page.getByRole('heading', { name: 'Words' })).toBeVisible();
    await page.locator('main a[href^="/words/"]').first().waitFor();
    expect(await noXScroll(page)).toBeLessThanOrEqual(0);

    // A filter with one page of rows, so the last row is really the last.
    await page.goto('/words?topic=numbers');
    await page.locator('main a[href^="/words/"]').first().waitFor();
    const { rowBottom, barTop } = await page.evaluate(async () => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const rows = [
        ...document.querySelectorAll<HTMLElement>('main a[href^="/words/"]'),
      ];
      return {
        rowBottom: rows.at(-1)!.getBoundingClientRect().bottom,
        barTop: document
          .querySelector('nav[aria-label="Main"]')!
          .getBoundingClientRect().top,
      };
    });
    expect(rowBottom).toBeLessThanOrEqual(barTop);

    await page.goto('/words');
    await page.locator('main a[href^="/words/"]').first().click();
    await expect(page.getByTestId('progress-row').first()).toBeVisible();
    expect(await noXScroll(page)).toBeLessThanOrEqual(0);

    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    expect(await noXScroll(page)).toBeLessThanOrEqual(0);
  });
});
