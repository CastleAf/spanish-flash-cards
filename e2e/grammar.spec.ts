import { test, expect } from '@playwright/test';

test('search a form, open its table, and go back to the search', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Grammar' })
    .click();
  const search = page.getByRole('searchbox', { name: 'Search verbs' });
  await search.fill('tuve');
  await page.getByRole('link', { name: /^tener/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('tener');
  await expect(
    page.getByRole('table', { name: 'Pretérito indefinido' }),
  ).toContainText('tuvisteis');
  await page.getByRole('link', { name: 'Back to grammar' }).click();
  await expect(search).toHaveValue('tuve');
});

test('a tense opened from the end of the list starts at its top', async ({
  page,
}) => {
  await page.goto('/grammar');
  await page.getByRole('link', { name: /Imperativo negativo/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Imperativo negativo',
  );
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('drill: an answer, the result, and the next question', async ({
  page,
}) => {
  await page.goto('/grammar/drill?verb=vivir');
  await expect(page.getByText('1 of 6')).toBeVisible();
  await page.getByRole('textbox').fill('xyz');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('The answer is');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('2 of 6')).toBeVisible();
  await expect(page.getByRole('textbox')).toBeFocused();
});

test.describe('smallest iPhone width', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test('no horizontal scroll on the grammar pages', async ({ page }) => {
    for (const path of [
      '/grammar',
      '/grammar?q=tuve',
      '/grammar/verbs/interponer',
      '/grammar/topics/ser-estar',
      '/grammar/drill?tense=subjuntivo-pluscuamperfecto',
    ]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
        path,
      ).toBeLessThanOrEqual(0);
    }
  });
});
