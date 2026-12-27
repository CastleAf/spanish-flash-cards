import { test, expect } from '@playwright/test';

test('grammar works offline without having been opened before', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.goto('/grammar/verbs/tener');
  await expect(
    page.getByRole('table', { name: 'Pretérito indefinido' }),
  ).toContainText('tuvisteis');
});
