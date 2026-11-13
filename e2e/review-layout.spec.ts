import { test, expect } from '@playwright/test';

for (const [width, height] of [
  [390, 844],
  [393, 852],
  [375, 667],
]) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height } });

    test('the review screen fits without scrolling, know-it row included', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await page.getByRole('button', { name: /Start review/ }).click();
      await expect(page.getByText('Tap to reveal')).toBeVisible();

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollHeight -
          document.documentElement.clientHeight,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      const box = await page
        .getByRole('button', { name: 'I already know this' })
        .boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(height);

      // The card sits between the header bubble and the grade row.
      const mover = page.getByTestId('card-mover');
      const before = await mover.boundingBox();
      const grades = await page
        .getByRole('button', { name: 'Forgot' })
        .boundingBox();
      expect(before!.height).toBeGreaterThanOrEqual(300);
      expect(before!.height).toBeLessThanOrEqual(460);
      expect(before!.y).toBeGreaterThanOrEqual(176);
      expect(before!.y + before!.height).toBeLessThanOrEqual(grades!.y);

      // The card stays put when the row switches to Next card.
      await page.getByRole('button', { name: 'Forgot' }).click();
      await expect(
        page.getByRole('button', { name: 'Next card' }),
      ).toBeVisible();
      expect(await mover.boundingBox()).toEqual(before);
    });

    test('the placement screen fits without scrolling, both buttons inside', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/placement');
      await expect(page.getByText('Tap to check the meaning')).toBeVisible();
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollHeight -
          document.documentElement.clientHeight,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      for (const name of [/Don't know/, /I know it/]) {
        const box = await page.getByRole('button', { name }).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.y).toBeGreaterThanOrEqual(0);
        expect(box!.y + box!.height).toBeLessThanOrEqual(height);
      }
    });
  });
}
