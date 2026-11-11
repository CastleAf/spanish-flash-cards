# Phase 0 Foundations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An empty app shell that is installable on an iPhone from a live Cloudflare Pages URL and works offline, with lint, unit tests, e2e tests and CI gating every deploy.

**Architecture:** A Vite + React + TypeScript SPA with Tailwind for styling and `vite-plugin-pwa` (Workbox) for the manifest and a precaching service worker. GitHub Actions runs every check on each push; only a green run on `main` deploys the tested `dist/` to Cloudflare Pages with Wrangler.

**Tech Stack:** Node 24, npm, Vite, React 19, TypeScript (strict), Tailwind CSS v4 (`@tailwindcss/vite`), `vite-plugin-pwa`, `@vite-pwa/assets-generator`, Vitest + Testing Library (jsdom), Playwright, ESLint (flat config) + Prettier, GitHub Actions, Wrangler.

**Spec:** `PLAN.md`: §7 Phase 0, plus N3 (installable), N1 (offline, app-shell part only), N6 (`lang`), N8 (tests + CI), §4.1–4.2 (stack, layout), §9 (iOS constraints).

**Out of scope for this plan:** the Phase 0 design mockups (do them separately with superpowers:brainstorming; the chosen direction becomes design tokens later), the iOS "Add to Home Screen" sheet (Phase 2), R2 (Phase 1), React Router, Zustand, Dexie (added when first needed).

**Branch:** work on `phase-0-foundations`; merge to `main` only in Task 5, with the user's approval.

## Global Constraints

- Node 24, npm; `package-lock.json` committed; CI installs with `npm ci`.
- TypeScript `strict: true`.
- App name `Spanish Flash Cards`, short name `Flashcards`, UI language English (`<html lang="en">`).
- Primary target: installed PWA on iPhone Safari. e2e layout tests use Playwright's `iPhone 15` (WebKit) profile.
- Initial JS under 200 KB gzipped (N5).
- Deploy happens only after every check passes on `main`; nothing deploys from a branch.
- Cloudflare Pages project name `spanish-flash-cards`, production branch `main`.
- Prettier never rewrites Markdown (`*.md` is in `.prettierignore`), so `PLAN.md` and `CLAUDE.md` stay as written.
- Folder layout follows `PLAN.md` §4.2: app code under `src/app/`; no empty placeholder folders.

## Review Focus

1. **A stale service worker after a deploy.** The user must get the new version on next launch, not be stuck on the old one forever → `registerType: 'autoUpdate'` (Task 3) and `sw.js` served with a no-long-cache header (checked in Task 5).
2. **Offline reload on a non-root URL.** It must show the app, not Safari's offline error → offline deep-link e2e test (Task 3).
3. **Manifest and icons missing from the precache.** The installed app opened offline must still have them → offline `fetch('/manifest.webmanifest')` assertion (Task 3).
4. **Horizontal scrolling on the smallest iPhone width (320 px)** → overflow e2e test (Task 2).
5. **Content under the notch or status bar in standalone mode** (`viewport-fit=cover` without safe-area padding) → viewport e2e test (Task 2) plus the manual standalone check on the iPhone (Task 5).

---

### Task 1: Scaffold, unit tests, lint and format

**Files:**
- Create: `package.json`, `package-lock.json`, `index.html`, `vite.config.ts`, `tsconfig*.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.gitignore`, `src/main.tsx`, `src/index.css`, `src/vite-env.d.ts`, `src/test/setup.ts`
- Create: `src/app/App.tsx`
- Test: `src/app/App.test.tsx`
- Modify: `CLAUDE.md` (add a Commands section)

**Interfaces:**
- Produces: `src/app/App.tsx` default-exports `App(): JSX.Element`, which renders one `<h1>Spanish Flash Cards</h1>`.
- Produces npm scripts used by every later task and CI: `dev`, `build` (`tsc -b && vite build`), `preview`, `typecheck` (`tsc -b`), `lint` (`eslint .`), `format`, `format:check` (`prettier --check .`), `test` (`vitest run`).

- [ ] **Step 1: Scaffold from create-vite's official `react-ts` template.** The repo root isn't empty, so scaffold into a temporary folder and move the files in. Keep the existing `README.md`. Remove the template's demo content (counter, `App.css`, `src/assets/react.svg`, `public/vite.svg`) and move `App.tsx` to `src/app/App.tsx`. Run `npm install`.

- [ ] **Step 2: Add test tooling.** Install `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`. In `vite.config.ts` add a `test` block: `environment: 'jsdom'`, `globals: true`, `setupFiles: ['./src/test/setup.ts']` (imports `@testing-library/jest-dom/vitest`), `include: ['src/**/*.test.{ts,tsx}']` (so Playwright's `e2e/*.spec.ts` files are never picked up). Add `vitest/globals` to the app tsconfig `types`.

- [ ] **Step 3: Write the failing test** in `src/app/App.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the app shell heading', () => {
  render(<App />);
  expect(
    screen.getByRole('heading', { level: 1, name: 'Spanish Flash Cards' }),
  ).toBeInTheDocument();
});
```

- [ ] **Step 4: Run it and confirm it fails**

Run: `npm test`
Expected: FAIL, no heading named "Spanish Flash Cards".

- [ ] **Step 5: Make `App` render the heading and nothing else of substance.** In `index.html`, set `<html lang="en">` and `<title>Spanish Flash Cards</title>`.

- [ ] **Step 6: Run it and confirm it passes**

Run: `npm test`
Expected: PASS (1 test).

- [ ] **Step 7: Add Prettier and finish lint setup.** Install `prettier` and `eslint-config-prettier` and add the latter last in `eslint.config.js`. Use `.prettierrc.json` `{ "singleQuote": true }`. List `dist`, `dev-dist`, `playwright-report`, `test-results`, `package-lock.json`, `*.md` in `.prettierignore` and ignore the same build/test folders in ESLint and `.gitignore`. Add the `typecheck`, `format` and `format:check` scripts. Run `npm run format` once.

- [ ] **Step 8: Verify everything**

Run: `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build`
Expected: all exit 0. The build output lists one JS chunk well under 200 KB gzip.

- [ ] **Step 9: Add a `## Commands` section to `CLAUDE.md`**, one line per script above.

- [ ] **Step 10: Commit**

```bash
git checkout -b phase-0-foundations
git add -A
git commit -m "feat: scaffold Vite + React + TS app shell with Vitest, ESLint, Prettier"
```

---

### Task 2: Mobile shell layout and Playwright (iPhone profile)

**Files:**
- Create: `playwright.config.ts`, `e2e/shell.spec.ts`
- Modify: `vite.config.ts` (Tailwind plugin), `src/index.css`, `index.html` (viewport meta), `src/app/App.tsx` (layout classes), `package.json` (`test:e2e` script)

**Interfaces:**
- Consumes: `App` and the npm scripts from Task 1.
- Produces: the `test:e2e` script (`playwright test`) and a Playwright config that later tasks extend. `baseURL` = `process.env.E2E_BASE_URL ?? 'http://localhost:4173'`. A `webServer` (`npm run build && npm run preview -- --port 4173 --strictPort`) is used only when `E2E_BASE_URL` is unset, so the same tests can run against the live site in Task 5. One project for now: `iphone` = `devices['iPhone 15']`.

- [ ] **Step 1: Install and configure Playwright.** Install `@playwright/test`, run `npx playwright install webkit chromium`, create `playwright.config.ts` as described in Interfaces with `testDir: 'e2e'`, and add the `test:e2e` script.

- [ ] **Step 2: Write the failing tests** in `e2e/shell.spec.ts`:

```ts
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
```

- [ ] **Step 3: Run them and confirm the viewport test fails**

Run: `npm run test:e2e`
Expected: FAIL on `viewport-fit=cover` (the template's viewport meta lacks it).

- [ ] **Step 4: Implement the shell layout.** Add Tailwind v4 via `@tailwindcss/vite` (`@import "tailwindcss";` in `src/index.css`). Set the viewport meta to `width=device-width, initial-scale=1, viewport-fit=cover`. The root container in `App` takes `min-height: 100dvh` and pads all four sides with at least `env(safe-area-inset-*)`. The heading is centred. No design tokens yet; neutral colours only.

- [ ] **Step 5: Run all checks**

Run: `npm run test:e2e && npm test && npm run lint && npm run typecheck`
Expected: all pass (2 e2e tests on `iphone`).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: mobile shell layout with safe areas, Playwright iPhone e2e"
```

---

### Task 3: PWA: manifest, icons, offline precache

**Files:**
- Create: `public/icon.svg` (placeholder source icon), `pwa-assets.config.ts`, generated PNG/ICO icons in `public/`, `e2e/pwa.spec.ts`, `e2e/offline.spec.ts`
- Modify: `vite.config.ts` (`VitePWA` plugin), `index.html` (icon + Apple meta tags), `playwright.config.ts` (add `chromium-offline` project), `package.json` (`icons` script)

**Interfaces:**
- Consumes: Playwright config from Task 2.
- Produces: `/manifest.webmanifest` and `/sw.js` in the build output. Playwright projects become `iphone` (`devices['iPhone 15']`, `testIgnore: /offline\.spec/`) and `chromium-offline` (`devices['Pixel 7']`, `testMatch: /offline\.spec/`). The offline test runs on Chromium because Playwright's service-worker support (`response.fromServiceWorker()`) is Chromium-only. The real-Safari offline check is manual, in Task 5.

- [ ] **Step 1: Write the failing manifest test** in `e2e/pwa.spec.ts`:

```ts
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
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /180x180/);
});
```

- [ ] **Step 2: Write the failing offline test** in `e2e/offline.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test('works offline after the first visit, including deep links and the manifest', async ({ page, context }) => {
  const heading = page.getByRole('heading', { level: 1, name: 'Spanish Flash Cards' });
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  const reload = await page.reload();
  expect(reload?.fromServiceWorker()).toBe(true);
  await expect(heading).toBeVisible();

  await page.goto('/some/deep/link');
  await expect(heading).toBeVisible();

  expect(await page.evaluate(async () => (await fetch('/manifest.webmanifest')).ok)).toBe(true);
});
```

Add the `chromium-offline` project (see Interfaces) and run `npx playwright install chromium` if needed.

- [ ] **Step 3: Run them and confirm they fail**

Run: `npm run test:e2e`
Expected: FAIL. No manifest link; the service worker controller never appears.

- [ ] **Step 4: Generate placeholder icons.** Create a simple placeholder `public/icon.svg` (it gets replaced once a design is picked). Install `@vite-pwa/assets-generator` and configure `pwa-assets.config.ts` with the `minimal2023Preset` and `images: ['public/icon.svg']`. Add the script `"icons": "pwa-assets-generator"`, run it, and commit the generated files.

- [ ] **Step 5: Configure `VitePWA` in `vite.config.ts`**:
  - `registerType: 'autoUpdate'`
  - manifest: the values the test asserts, plus `orientation: 'portrait'`, `theme_color` and `background_color` `'#ffffff'`, and icons `pwa-64x64.png`, `pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png` (purpose `maskable`)
  - `workbox.globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}']`
  - SPA navigation fallback to `index.html`

  In `index.html` add `<link rel="icon" href="/favicon.ico">`, `<link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png">`, `<meta name="apple-mobile-web-app-title" content="Flashcards">` and `<meta name="theme-color" content="#ffffff">`.

- [ ] **Step 6: Run all checks**

Run: `npm run test:e2e && npm test && npm run lint && npm run typecheck`
Expected: all pass (3 tests on `iphone`, 1 on `chromium-offline`).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: PWA manifest, placeholder icons and offline precache"
```

---

### Task 4: GitHub Actions CI

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: npm scripts from Tasks 1–3.
- Produces: a workflow named `CI`, triggered on every `push` and `pull_request`, with a job `check` that uploads the built `dist/` as artifact `dist`. Task 5 adds a `deploy` job that depends on it.

- [ ] **Step 1: Write the `check` job** (`ubuntu-latest`). Steps:
  1. Checkout.
  2. `actions/setup-node` with `node-version: 24` and `cache: npm`.
  3. `npm ci`.
  4. `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build`.
  5. `npx playwright install --with-deps webkit chromium`.
  6. `npm run test:e2e`.
  7. Upload `dist/` as artifact `dist`.
  8. On failure only, upload `playwright-report/`.

- [ ] **Step 2: Push the branch and verify CI**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: lint, typecheck, unit, build and e2e on every push"
git push -u origin phase-0-foundations
```

Expected: the `CI` run for `phase-0-foundations` is green at https://github.com/CastleAf/spanish-flash-cards/actions. `gh` isn't installed, so the user checks this in the browser. If it's red, fix and push again before Task 5.

---

### Task 5: Cloudflare Pages deploy and iPhone acceptance

**Files:**
- Modify: `.github/workflows/ci.yml` (add `deploy` job), `package.json` (`wrangler` devDependency), `PLAN.md` (status line)

**Interfaces:**
- Consumes: the `check` job and its `dist` artifact from Task 4.
- Produces: the live production URL (`https://spanish-flash-cards.pages.dev`, or whatever subdomain Wrangler reports on creation; use that one everywhere below).

- [ ] **Step 1: Manual Cloudflare setup (the user does this, with the implementer guiding):**
  1. Install `wrangler` as a devDependency.
  2. `npx wrangler login`.
  3. `npx wrangler pages project create spanish-flash-cards --production-branch=main`, and note the URL it prints.
  4. In the Cloudflare dashboard, create an API token with **Account → Cloudflare Pages → Edit**, and copy the Account ID.
  5. In GitHub → repo Settings → Secrets and variables → Actions, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

- [ ] **Step 2: Add the `deploy` job.** It has `needs: check` and `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`. It downloads artifact `dist` (it does not rebuild, so the deployed files are exactly the tested ones), runs `npm ci`, then `npx wrangler pages deploy dist --project-name=spanish-flash-cards --branch=main` with the two secrets as env vars. Commit and push to the branch, and confirm `check` is green and `deploy` is skipped there.

- [ ] **Step 3: Merge to `main` (ask the user first; this publishes the site).** Do it via a GitHub PR, or with `git checkout main && git merge --ff-only phase-0-foundations && git push`.

Expected: on `main`, both `check` and `deploy` are green.

- [ ] **Step 4: Verify the live site**

Run: `E2E_BASE_URL=https://spanish-flash-cards.pages.dev npm run test:e2e`
Expected: all e2e tests pass against production.

Run: `curl -sI https://spanish-flash-cards.pages.dev/sw.js | grep -i cache-control`
Expected: `max-age=0` / `must-revalidate` (or `no-cache`), not a long max-age (Review Focus #1). If it's long-cached, add `public/_headers` with `/sw.js` → `Cache-Control: no-cache` and redeploy.

- [ ] **Step 5: Manual iPhone acceptance (the user does this):**
  1. Open the live URL in Safari, then Share → Add to Home Screen. The name shows as "Flashcards" with the placeholder icon.
  2. Open it from the Home Screen. It runs standalone (no Safari bars), and the heading isn't under the notch or status bar (Review Focus #5).
  3. Turn on Airplane Mode, force-quit the app, and reopen it. The shell loads.

Expected: all three pass. This is the Phase 0 "done" criterion from `PLAN.md` §7.

- [ ] **Step 6: Record the result.** Update the `PLAN.md` status line to `Status: **Phase 0 done (design pending)**` with today's date. Commit and push to `main`.

```bash
git add PLAN.md
git commit -m "docs: mark Phase 0 foundations done"
git push
```
