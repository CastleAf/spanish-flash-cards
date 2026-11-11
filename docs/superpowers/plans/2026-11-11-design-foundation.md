# Design Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the "Pizarra viva" design system into the app: colour/shadow/radius tokens usable as Tailwind utilities, light/dark/system themes applied before first paint, self-hosted Manrope that works offline, a contrast test guarding the palette, and the PWA colours and icon redrawn to match.

**Architecture:** `src/design/tokens.css` is the single source of truth: raw `--ds-*` custom properties per theme (`:root` light, `:root[data-theme="dark"]` dark), mapped into Tailwind v4 utilities with `@theme inline`. A tiny inline script in `index.html` sets `data-theme` on `<html>` before the bundle loads; `src/design/theme.ts` keeps it in sync with the system setting at runtime. Tests read `tokens.css` as raw text, so the contrast test checks the same values the app ships.

**Tech Stack:** Tailwind CSS v4 (`@theme inline`), `@fontsource-variable/manrope` 5.x, vite-plugin-pwa (Workbox precache), Vitest + jsdom, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-11-visual-design-design.md` (§2 tokens, §5 themes, §6 accessibility). Screens (§3) and motion (§4) are Phase 2 and **out of scope** here.

**Branch:** `visual-design` (already created; the spec is committed there).

## Global Constraints

- Every hex, rgba, shadow and radius value is copied **verbatim** from spec §2.1, §2.3 and §2.4. No other colours.
- Token names are the spec's (`bg`, `surface`, `ink`, `muted`, `line`, `header`, `header-text`, `header-muted`, `header-track`, `primary`, `on-primary`, `primary-soft`, `accent`, `on-accent`, `accent-soft`, `accent-deep`). Raw properties are `--ds-<name>` and `--ds-shadow-<name>`.
- Tailwind colour utilities are `--color-<name>: var(--ds-<name>)`, so they read `bg-surface`, `text-ink` and so on. **Two shadow utilities are renamed** because `shadow-<color>` already exists for every colour token: spec `shadow-header` → utility `shadow-bubble`, spec `shadow-primary` → utility `shadow-cta`. The others keep their names: `shadow-card`, `shadow-button`, `shadow-raised`, `shadow-chip`, `shadow-nav`.
- Radius utilities: `rounded-bubble` 32px, `rounded-card` 28px, `rounded-panel` 26px, `rounded-list` 24px, `rounded-streak` 22px, `rounded-nav` 26px, `rounded-nav-item` 20px, `rounded-control` 18px, `rounded-tile` 11px. Pills use `rounded-full`. Spacing stays Tailwind's default 4px scale.
- Components never use raw hex values; only the token utilities.
- Theme preference: localStorage key **`sfc.theme`**, values `light` | `dark` | `system`; missing, invalid or unreadable → `system`. No settings UI in this plan (that's F29, Phase 2).
- Manrope is self-hosted. **No runtime request** to `fonts.googleapis.com` or `fonts.gstatic.com`. Only the `latin` and `latin-ext` subsets are precached.
- Initial JS stays under 200 KB gzipped (N5).
- Test commands: `npm test` (Vitest) and `npm run test:e2e` (Playwright, projects `iphone` and `chromium-offline`).

## Review Focus

1. **Storage blocked** (private mode, or `localStorage` throws): the page still renders and follows the system theme → Task 2 unit test plus e2e test.
2. **A corrupt stored preference** (for example `"blue"`) behaves like `system` → Task 2 unit test.
3. **System appearance changes while the app is open:** with `system`, the theme switches live; with an explicit `light`/`dark`, it doesn't → Task 2 unit test.
4. **First offline launch:** Manrope, including `ñ ¿ á`, renders with no network → Task 3 offline e2e assertion.
5. **A renamed icon file** would be served as `index.html` with 200 by the SPA fallback, giving a blank home-screen icon while CI stays green → Task 4 content-type check.

---

### Task 1: Tokens and the contrast guard

**Files:**
- Create: `src/design/tokens.css`, `src/test/contrast.ts`, `src/test/readCssVars.ts`
- Test: `src/test/contrast.test.ts`, `src/design/tokens.test.ts`
- Modify: `src/index.css`, `src/app/App.tsx`

**Interfaces:**
- Produces: `tokens.css`, structured as:
  - A `:root { … }` block with every `--ds-<name>` and `--ds-shadow-<name>` in its light value, plus `color-scheme: light`.
  - A `:root[data-theme="dark"] { … }` block with the dark values, plus `color-scheme: dark`.
  - One `@theme inline { … }` block with the `--color-*`, `--shadow-*` and `--radius-*` mappings from Global Constraints.
- Produces: `contrastRatio(foreground: string, background: string): number`, the WCAG 2.x ratio for 6-digit `#RRGGBB` input. It throws `Error` on any other format.
- Produces: `readCssVars(css: string, selector: string): Record<string, string>`, the `--ds-*` declarations of the rule whose selector is exactly `selector`, keyed **without** the `--ds-` prefix, values trimmed.

- [ ] **Step 1: Write the failing utility tests** in `src/test/contrast.test.ts`:

```ts
import { contrastRatio } from './contrast';
import { readCssVars } from './readCssVars';

test('contrastRatio matches known WCAG values', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 1);
});

test('contrastRatio rejects non-hex input', () => {
  expect(() => contrastRatio('rgba(0,0,0,1)', '#FFFFFF')).toThrow();
  expect(() => contrastRatio('#FFF', '#FFFFFF')).toThrow();
});

test('readCssVars reads only the exact selector block, without the prefix', () => {
  const css = ':root { --ds-bg: #F5F6F8; --other: 1px; }\n:root[data-theme="dark"] { --ds-bg: #11141B; }';
  expect(readCssVars(css, ':root')).toEqual({ bg: '#F5F6F8' });
  expect(readCssVars(css, ':root[data-theme="dark"]')).toEqual({ bg: '#11141B' });
});
```

- [ ] **Step 2: Write the failing token test** in `src/design/tokens.test.ts`. Import the CSS as text (`import css from './tokens.css?raw'`) and parse both themes with `readCssVars`.

```ts
const TEXT_PAIRS: [string, string][] = [
  ['ink', 'bg'], ['ink', 'surface'], ['muted', 'bg'], ['muted', 'surface'],
  ['header-text', 'header'], ['header-muted', 'header'], ['on-primary', 'primary'],
  ['primary', 'primary-soft'], ['primary', 'surface'],
  ['accent-deep', 'accent-soft'], ['accent-deep', 'surface'], ['on-accent', 'accent'],
];
// for theme of ['light', 'dark']:
//   test(`${theme}: ${fg} on ${bg} is at least 4.5:1`) → expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5)
//   test(`${theme}: accent on header is at least 3:1`) → >= 3
test('light and dark define exactly the same tokens', () => {
  expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
});
test('light theme uses the spec values', () => {
  expect(light).toMatchObject({ bg: '#F5F6F8', surface: '#FFFFFF', header: '#3D5C93', primary: '#34507F', accent: '#F0A07A' });
});
```

Generate one `test` per pair and theme with `test.each` so a failure names the pair.

- [ ] **Step 3: Run both test files and confirm they fail**

Run: `npm test`
Expected: FAIL. The modules `./contrast`, `./readCssVars` and `./tokens.css` are not found.

- [ ] **Step 4: Implement `contrastRatio` and `readCssVars`** in `src/test/`. They're test utilities, kept out of the app bundle. `readCssVars` locates the selector's `{ … }` block by exact selector text and parses `--ds-*: value;` lines.

- [ ] **Step 5: Create `src/design/tokens.css`** with every value from spec §2.1 (colours, both themes) and §2.4 (shadows, both themes; dark `shadow-header` is `none`). Add the `@theme inline` mappings and radii from Global Constraints. In `src/index.css`:
  - Import it after `@import 'tailwindcss';`.
  - Add a base rule: `html, body { background: var(--color-bg); color: var(--color-ink); }`.

- [ ] **Step 6: Switch the shell to tokens.** In `src/app/App.tsx`, replace `bg-white` with `bg-bg` and `text-neutral-900` with `text-ink`. Nothing else changes.

- [ ] **Step 7: Run all checks**

Run: `npm test && npm run lint && npm run typecheck && npm run test:e2e`
Expected: all pass. Vitest lists the contrast tests and the 26 pair checks (13 per theme) by name. The existing e2e tests still pass.

- [ ] **Step 8: Commit**

```bash
git add src/design src/test/contrast.ts src/test/readCssVars.ts src/test/contrast.test.ts src/index.css src/app/App.tsx
git commit -m "feat: Pizarra viva design tokens with contrast test"
```

---

### Task 2: Light, dark and system themes

**Files:**
- Create: `src/design/theme.ts`, `e2e/theme.spec.ts`
- Test: `src/design/theme.test.ts`
- Modify: `index.html` (inline script, theme-color metas), `src/main.tsx`

**Interfaces:**
- Consumes: `tokens.css` from Task 1 (dark values apply under `:root[data-theme="dark"]`).
- Produces: in `src/design/theme.ts`:
  - `THEME_STORAGE_KEY = 'sfc.theme'`
  - `type ThemePreference = 'light' | 'dark' | 'system'` and `type Theme = 'light' | 'dark'`
  - `readThemePreference(storage: Pick<Storage, 'getItem'> | null): ThemePreference`
  - `resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): Theme`
  - `safeLocalStorage(): Storage | null`, which returns `null` if accessing `window.localStorage` throws
  - `startThemeSync(root: HTMLElement, storage: Pick<Storage, 'getItem'> | null, media: Pick<MediaQueryList, 'matches' | 'addEventListener' | 'removeEventListener'>): () => void`, which sets `root.dataset.theme` now, re-resolves on every media `change` event (re-reading the preference), and returns an unsubscribe function

- [ ] **Step 1: Write the failing unit tests** in `src/design/theme.test.ts`. Use a fake media object, `{ matches, addEventListener, removeEventListener }`, that records its listener so the test can fire it.

```ts
test('stored values are read; anything else means system', () => {
  expect(readThemePreference({ getItem: () => 'dark' })).toBe('dark');
  expect(readThemePreference({ getItem: () => 'light' })).toBe('light');
  expect(readThemePreference({ getItem: () => 'blue' })).toBe('system');
  expect(readThemePreference({ getItem: () => null })).toBe('system');
  expect(readThemePreference(null)).toBe('system');
  expect(readThemePreference({ getItem: () => { throw new Error('denied'); } })).toBe('system');
});

test('resolveTheme follows the system only for "system"', () => {
  expect(resolveTheme('system', true)).toBe('dark');
  expect(resolveTheme('system', false)).toBe('light');
  expect(resolveTheme('light', true)).toBe('light');
  expect(resolveTheme('dark', false)).toBe('dark');
});

test('system preference follows live appearance changes', () => {
  // storage returns null, media.matches = true → root.dataset.theme === 'dark'
  // set media.matches = false, fire change → 'light'
});

test('an explicit preference ignores appearance changes', () => {
  // storage returns 'light', media.matches = true → 'light'; fire change → still 'light'
});

test('unsubscribe removes the listener', () => {
  // call the returned function → removeEventListener called with 'change' and the same listener
});

test('index.html sets the theme in an inline script before the app bundle', () => {
  // import html from '../../index.html?raw'
  // expect(html.indexOf(THEME_STORAGE_KEY)).toBeGreaterThan(-1)
  // expect(html.indexOf(THEME_STORAGE_KEY)).toBeLessThan(html.indexOf('<script type="module"'))
});
```

- [ ] **Step 2: Write the failing e2e tests** in `e2e/theme.spec.ts`. They run in the `iphone` project by default.

```ts
test('light system appearance uses the light theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 246, 248)');
});

test('dark system appearance uses the dark theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(17, 20, 27)');
});

test('a stored preference overrides the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('sfc.theme', 'light'));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('blocked storage still renders, following the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Spanish Flash Cards' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
```

- [ ] **Step 3: Run them and confirm they fail**

Run: `npm test` and then `npm run test:e2e`
Expected: unit tests FAIL (`./theme` not found). e2e tests FAIL (there's no `data-theme` attribute).

- [ ] **Step 4: Implement `src/design/theme.ts`** with the signatures above.

- [ ] **Step 5: Add the pre-paint script and wire up runtime sync.**
  - In `index.html`, add a classic inline `<script>` in `<head>`, before any stylesheet or module script. It reads `localStorage['sfc.theme']` inside `try/catch`, treats anything other than `light`/`dark` as `system`, resolves `system` with `matchMedia('(prefers-color-scheme: dark)')`, and sets `document.documentElement.dataset.theme`. It's a handful of lines, with no imports.
  - Replace the single `theme-color` meta with two:
    - `<meta name="theme-color" content="#3D5C93" media="(prefers-color-scheme: light)" />`
    - the same tag with `#2B3E63` and `(prefers-color-scheme: dark)`.
  - In `src/main.tsx`, before rendering, call `startThemeSync(document.documentElement, safeLocalStorage(), window.matchMedia('(prefers-color-scheme: dark)'))`.

- [ ] **Step 6: Run all checks**

Run: `npm test && npm run lint && npm run typecheck && npm run test:e2e`
Expected: all pass, including the 4 new theme e2e tests.

- [ ] **Step 7: Commit**

```bash
git add src/design/theme.ts src/design/theme.test.ts e2e/theme.spec.ts index.html src/main.tsx
git commit -m "feat: light/dark/system theme applied before first paint"
```

---

### Task 3: Self-hosted Manrope, available offline

**Files:**
- Modify: `package.json` (dependency), `src/main.tsx` (font import), `src/design/tokens.css` (`--font-sans`), `vite.config.ts` (precache glob), `e2e/shell.spec.ts`, `e2e/offline.spec.ts`

**Interfaces:**
- Consumes: `tokens.css` `@theme inline` block from Task 1.
- Produces: the `font-sans` utility, and the default body font, is `'Manrope Variable', system-ui, sans-serif`.

- [ ] **Step 1: Write the failing e2e assertions.**
  - In `e2e/shell.spec.ts`, add:

```ts
test('uses self-hosted Manrope and never calls Google Fonts', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => { if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) external.push(r.url()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-family', /^"?Manrope Variable"?/);
  expect(
    await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('700 16px "Manrope Variable"', 'ñ¿á');
    }),
  ).toBe(true);
  expect(external).toEqual([]);
});
```

  - In `e2e/offline.spec.ts`, at the end of the existing offline test, while still offline, add:

```ts
expect(
  await page.evaluate(async () => (await document.fonts.load('700 16px "Manrope Variable"', 'ñ¿á')).length),
).toBeGreaterThan(0);
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `npm run test:e2e`
Expected: FAIL. The font-family is the system font, and `document.fonts.check` is false.

- [ ] **Step 3: Implement.**
  - `npm install @fontsource-variable/manrope`, then `import '@fontsource-variable/manrope';` at the top of `src/main.tsx`.
  - In the `@theme inline` block, add `--font-sans: 'Manrope Variable', system-ui, sans-serif;`.
  - In `vite.config.ts`, keep `woff2` out of the generic glob, and add `'**/*-latin-*.woff2'` as a second `globPatterns` entry. That matches `latin` and `latin-ext` but not `cyrillic`, `greek` or `vietnamese`.

- [ ] **Step 4: Check the precache contents**

Run: `npm run build && grep -o 'manrope[^"]*woff2' dist/sw.js | sort -u`
Expected: only `latin` and `latin-ext` file names. If Fontsource names its files differently, adjust the glob so this holds, and ledger it as a ruling.

- [ ] **Step 5: Run all checks**

Run: `npm test && npm run lint && npm run typecheck && npm run test:e2e && npm run build`
Expected: all pass, and the build output's JS is still under 200 KB gzipped.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/main.tsx src/design/tokens.css vite.config.ts e2e/shell.spec.ts e2e/offline.spec.ts
git commit -m "feat: self-host Manrope and precache latin subsets for offline use"
```

---

### Task 4: PWA colours and redrawn app icon

**Files:**
- Modify: `public/icon.svg`, generated icons in `public/` (via `npm run icons`), `vite.config.ts` (manifest colours), `e2e/pwa.spec.ts`

**Interfaces:**
- Consumes: the palette from spec §2.1.

- [ ] **Step 1: Write the failing e2e assertions** in `e2e/pwa.spec.ts`, inside the existing manifest test after the manifest is parsed:

```ts
expect(m).toMatchObject({ theme_color: '#3D5C93', background_color: '#F5F6F8' });
const iconUrls = [
  ...m.icons.map((i: { src: string }) => i.src),
  (await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'))!,
];
for (const src of iconUrls) {
  const icon = await request.get(new URL(src, page.url()).toString());
  expect(icon.status(), src).toBe(200);
  expect(icon.headers()['content-type'], src).toContain('image/png');
}
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm run test:e2e -- e2e/pwa.spec.ts`
Expected: FAIL on `theme_color` (it's currently `#ffffff`).

- [ ] **Step 3: Implement.**
  - Redraw `public/icon.svg` in the same 512×512 layout as the current placeholder: background `#3D5C93`, the white rounded card shape unchanged, and the inner bar in `#F0A07A`.
  - Run `npm run icons`.
  - In `vite.config.ts`, set manifest `theme_color: '#3D5C93'` and `background_color: '#F5F6F8'`.
  - Open `public/apple-touch-icon-180x180.png` to check it visually: a blue tile, a white card, an apricot bar.

- [ ] **Step 4: Run all checks**

Run: `npm test && npm run lint && npm run typecheck && npm run format:check && npm run test:e2e`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add public vite.config.ts e2e/pwa.spec.ts
git commit -m "feat: Pizarra viva app icon and PWA theme colours"
```
