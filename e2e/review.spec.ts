import { test, expect, type Page } from '@playwright/test';

const newWords = (page: Page) => page.getByRole('group', { name: 'new words' });

/** The header advances while the old card is still exiting; wait for the new one. */
const cardReady = (page: Page) =>
  expect(page.getByTestId('card-mover')).not.toHaveAttribute(
    'style',
    /opacity: 0/,
  );

/** The Spanish line on the back face (rendered even while the face is inert). */
const spanishOf = (page: Page) =>
  page
    .getByTestId('face-back')
    .locator('span[lang="es"]')
    .first()
    .textContent();

test('a full session: Today → grade by button and by swipe → back on Today', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(newWords(page)).toHaveText(/^10/);

  await page.getByRole('button', { name: /Start review/ }).click();
  await expect(page.getByText('1 of 10')).toBeVisible();
  await page.getByRole('button', { name: 'Knew it' }).click();
  await expect(page.getByText('2 of 10')).toBeVisible();
  await cardReady(page);

  const mover = page.getByTestId('card-mover');
  // Let the enter animation finish, so the drag starts on the settled card.
  await mover.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  const box = await mover.boundingBox();
  expect(box).not.toBeNull();
  const y = box!.y + box!.height / 2;
  const x = box!.x + box!.width / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const dx = box!.width * 0.5;
  for (let i = 1; i <= 5; i++) await page.mouse.move(x + (dx * i) / 5, y);
  await page.mouse.up();
  await expect(page.getByText('3 of 10')).toBeVisible();

  await page.getByRole('button', { name: 'End session' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(newWords(page)).toHaveText(/^8/);
});

test('speakers stay the tap target above the card on both faces', async ({
  page,
}) => {
  const topButtonAt = (name: string) =>
    page.getByRole('button', { name }).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document
        .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        ?.closest('button')
        ?.getAttribute('aria-label');
    });
  // Hit-test only once the card is still: mid-flip, Linux WebKit hit-tests
  // the turning card inconsistently (the CI runner saw "undefined").
  const settled = () =>
    page
      .getByTestId('card-mover')
      .evaluate((el) =>
        Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
      );

  await page.goto('/');
  await page.getByRole('button', { name: /Start review/ }).click();
  await cardReady(page);
  await settled();
  expect(await topButtonAt('Play pronunciation')).toBe('Play pronunciation');

  await page.getByRole('button', { name: 'Reveal the answer' }).click();
  await settled();
  expect(await topButtonAt('Play example')).toBe('Play example');
});

test('placement: three words marked known disappear from review', async ({
  page,
}) => {
  await page.goto('/');
  await expect(newWords(page)).toHaveText(/^10/);
  await page.getByRole('button', { name: 'Skip words I know' }).click();
  const known: string[] = [];
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText('Tap to check the meaning')).toBeVisible();
    known.push((await spanishOf(page))!);
    await page.getByRole('button', { name: 'I know it' }).click();
    await expect(page.getByText(`${i + 2} of`)).toBeVisible();
    await cardReady(page);
  }
  expect(new Set(known).size).toBe(3);
  await page.getByRole('button', { name: 'Back to today' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(newWords(page)).toHaveText(/^10/);

  await page.getByRole('button', { name: /Start review/ }).click();
  for (let i = 1; i <= 7; i++) {
    await expect(page.getByText(`${i} of`)).toBeVisible();
    await cardReady(page);
    expect(known).not.toContain(await spanishOf(page));
    await page.getByRole('button', { name: 'Knew it' }).click();
  }
});

test('reduced motion: the next card appears with no transition', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: /Start review/ }).click();
  await expect(page.getByText('1 of 10')).toBeVisible();
  await page.getByRole('button', { name: 'Knew it' }).click();
  await expect(page.getByText('2 of 10')).toBeVisible();
  const durations = await page.evaluate(() =>
    ['[data-testid="card-mover"]', '.card-flip'].map(
      (selector) =>
        getComputedStyle(document.querySelector(selector)!).transitionDuration,
    ),
  );
  expect(durations).toEqual(['0s', '0s']);
});

for (const [width, height] of [
  [320, 568],
  [375, 667],
]) {
  test.describe(`card back at ${width}×${height}`, () => {
    test.use({ viewport: { width, height } });

    test('review card wraps long text with no horizontal scroll (Review Focus 4)', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await page.getByRole('button', { name: /Start review/ }).click();
      await page.getByRole('button', { name: 'Reveal the answer' }).click();
      await expect(
        page.getByRole('button', { name: 'Show the Spanish side' }),
      ).toBeVisible();

      const m = await page.evaluate(() => {
        const doc = document.documentElement;
        const back = document.querySelector<HTMLElement>(
          '[data-testid="face-back"]',
        )!;
        return {
          pageX: doc.scrollWidth - doc.clientWidth,
          backX: back.scrollWidth - back.clientWidth,
          backY: back.scrollHeight - back.clientHeight,
        };
      });
      expect(m.pageX).toBe(0);
      expect(m.backX).toBeLessThanOrEqual(0);
      // The back face fits: nothing is clipped, and nothing scrolls.
      expect(m.backY).toBeLessThanOrEqual(0);
    });

    test('the back still fits with the longest real content (three translations, a form note, a long example)', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await page.getByRole('button', { name: /Start review/ }).click();
      await page.getByRole('button', { name: 'Reveal the answer' }).click();
      const overflow = await page.evaluate(() => {
        const back = document.querySelector<HTMLElement>(
          '[data-testid="face-back"]',
        )!;
        const translation = [...back.querySelectorAll('span')].find((el) =>
          el.className.includes('extrabold'),
        )!;
        translation.textContent =
          '(that) I go out, (that) he/she goes out, (that) he/she leaves';
        const note = document.createElement('span');
        note.className = 'text-sm text-muted';
        note.textContent = '1st/3rd person singular present subjunctive';
        translation.after(note);
        const es = [...back.querySelectorAll('span[lang="es"]')].at(-1)!;
        es.textContent =
          'Respecto a tu pregunta, no tengo una respuesta clara.';
        es.nextElementSibling!.textContent =
          "Regarding your question, I don't have a clear answer.";
        return back.scrollHeight - back.clientHeight;
      });
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
}
