import { test, expect } from '@playwright/test';

const tabs = (page: import('@playwright/test').Page) =>
  page.getByRole('navigation', { name: 'Main' });

test('setting new words per day to 5 shows 5 new words on Today', async ({
  page,
}) => {
  await page.goto('/settings');
  const value = page.getByTestId('new-per-day');
  await expect(value).toHaveText('10');
  for (let n = 9; n >= 5; n--) {
    await page.getByRole('button', { name: 'Fewer new words' }).click();
    await expect(value).toHaveText(String(n));
  }
  await tabs(page).getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('group', { name: 'new words' })).toHaveText(/^5/);
});

test('export then import the same file → "Nothing new to import."', async ({
  page,
}, testInfo) => {
  // Always exercise the <a download> path, whatever WebKit offers.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: undefined,
      configurable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: undefined,
      configurable: true,
    });
  });
  await page.goto('/settings');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export progress' }).click(),
  ]);
  const path = testInfo.outputPath('backup.json');
  await download.saveAs(path);
  await page.getByTestId('import-input').setInputFiles(path);
  await expect(page.getByRole('status')).toHaveText(
    'Nothing new to import. Settings restored from the backup.',
  );
});
