import { test, expect, type Page } from '@playwright/test';

/** A real touch drag to the right: mouse input ignores touch-action, touch does not. */
async function touchDragRight(page: Page) {
  const box = await page.getByTestId('card-mover').boundingBox();
  expect(box).not.toBeNull();
  const x = box!.x + box!.width * 0.2;
  const y = box!.y + box!.height / 2;
  const dx = box!.width * 0.6;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, px?: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: px === undefined ? [] : [{ x: px, y }],
    });
  await touch('touchStart', x);
  for (let i = 1; i <= 8; i++) await touch('touchMove', x + (dx * i) / 8);
  await touch('touchEnd');
}

const cardReady = (page: Page) =>
  expect(page.getByTestId('card-mover')).not.toHaveAttribute(
    'style',
    /opacity: 0/,
  );

test('a touch swipe grades the card on the front', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: /Start review/ }).click();
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  await cardReady(page);
  await touchDragRight(page);
  await expect(page.getByText(/^2 of \d+$/)).toBeVisible();
});

test('a touch swipe grades the card on the flipped back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: /Start review/ }).click();
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  await cardReady(page);
  await page.getByRole('button', { name: 'Reveal the answer' }).tap();
  await expect(
    page.getByRole('button', { name: 'Show the Spanish side' }),
  ).toBeVisible();
  await touchDragRight(page);
  await expect(page.getByText(/^2 of \d+$/)).toBeVisible();
});
