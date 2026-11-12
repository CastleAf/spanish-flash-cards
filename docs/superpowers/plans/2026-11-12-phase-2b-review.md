# Phase 2b: Review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The first usable app. Today shows what's due, the review screen grades cards with swipes or buttons and plays audio from the cache, and "Skip words I know" marks known words. It all works offline, on top of the Phase 2a study core.

**Architecture:**
- React Router 8 routes (`/`, `/review`, `/placement`) live under an `AppDataProvider`. It opens Dexie, loads words, and owns one shared audio player.
- Screens talk to the study core only through `src/db/` functions and the domain helpers.
- Card motion is Pointer Events plus CSS transitions, decided by a pure `decideSwipe`. Audio is a small module that caches only real MP3s and plays inside the tap.

**Tech Stack:** React 19, React Router **8.5.1** (`react-router` package, library mode), Tailwind 4 tokens (`src/design/tokens.css`), Dexie 4 + ts-fsrs 6.0.0 (2a), Vitest 5 + Testing Library + fake-indexeddb, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-12-phase-2b-review-design.md` (read it first). Also: the visual spec `docs/superpowers/specs/2026-11-11-visual-design-design.md` §2–§4, and the mockups https://claude.ai/artifact/WRE2azvjqiRWwbwJjYfbhG (row G: `G-Card`, `G-Today`, `G-Done2b`, `G-Placement`).

**Branch:** `phase-2b-review` (exists; the spec is committed on it).

## Global Constraints

- **Styling:** use Tailwind utilities from `src/design/tokens.css` only, never raw hex or rgba.
  - Shadows: `shadow-bubble` (the header), `shadow-card`, `shadow-button`, `shadow-cta` (primary), `shadow-chip`.
  - Radii: `rounded-bubble` 32, `rounded-card` 28, `rounded-panel` 26, `rounded-control` 18; chips are `rounded-full`.
- **Sizes and copy:** exactly as spec §5 and the visual spec §3.1/§3.3. Touch targets are ≥ 44 px; grade buttons are 58 px tall.
- **Spanish text:** every element showing Spanish has `lang="es"`. Icon-only buttons have an `aria-label`. The card's tap target is a real `<button>` labelled "Reveal the answer" / "Show the Spanish side".
- **Writes:** card state changes only through `src/db/actions.ts` (`gradeCard`, `markWordKnown`, `undoLast`). Dexie is touched only in `src/db/`.
- **Clock:** `src/domain/` and `src/db/` take `now`. UI code reads `new Date()` and passes it in.
- **Motion values** (visual spec §4):

  | Motion | Value |
  |---|---|
  | Flip | `rotateY(180deg)` 640 ms `cubic-bezier(.22,.8,.24,1)`, perspective 1600 px |
  | Exit right | `translateX(125%) rotate(9deg)` |
  | Exit left | `translateX(-125%) rotate(-9deg)` |
  | Exit up | `translateY(-110%)` |
  | Exits, timing | 330 ms `cubic-bezier(.5,0,.75,0)` with fade |
  | Enter | from `translateY(18px) scale(.95)` opacity 0, 460 ms `cubic-bezier(.2,.8,.2,1)` |
  | Spring back | 300 ms |
  | Button press | scale .96, 160 ms |
  | Reduced motion (`prefers-reduced-motion: reduce`) | every transition is removed |
- **Swipe thresholds:**
  - horizontal: `|dx| > 0.3 × width`, or `|vx| > 0.5` px/ms over the last ~80 ms;
  - up: `−dy > 0.25 × height`;
  - a tap is a move under 8 px;
  - rotation is at most 9°.
- **Dependencies:** the only new one is `react-router@^8.5.1` (import from `'react-router'`; `react-router-dom` no longer exists in v8). No gesture or animation libraries.
- **Tests:** `src/domain/**` and `src/db/**` tests start with `// @vitest-environment node`. Component tests use the default jsdom env plus `import 'fake-indexeddb/auto'`, with a unique DB name per test.
- **Phase gate:** no tab bar, settings UI, word list, streaks or practice modes.
- **Git:** work on `phase-2b-review`. A push to `main` deploys, so ask first.

## Review Focus

1. **Input arriving while a grade is saving or the card is exiting** (fast swipes, a double tap, a tap during the exit): exactly one grade is written for the shown card, and the next card is never graded by input meant for the previous one. Test in Task 5.
2. **Returning to the review screen after the 04:00 rollover** (the app left open overnight): the queue reloads for the new day instead of showing yesterday's leftovers. Test in Task 5.
3. **A word with no `audio` field** (possible after a pipeline change): no speaker buttons, autoplay does nothing, and nothing throws. Test in Task 4.
4. **Long content at the 320 px width** (multi-word translations, long example sentences): text wraps inside the card, and there is no horizontal page scroll. Test in Task 7.
5. **The first word load fails** (offline before the first precache): the Retry button recovers without a page reload. Test in Task 3.

---

### Task 1: Domain — per-direction budgets, counts, stats, placement batch

**Files:**
- Modify: `src/domain/session.ts`, `src/domain/session.test.ts`, `src/db/dailySession.ts`, `src/db/dailySession.test.ts`
- Create: `src/domain/stats.ts`, `src/domain/stats.test.ts`, `src/domain/placement.ts`, `src/domain/placement.test.ts`

**Interfaces:**
- Consumes: 2a's `buildDailySession`, `liveEvents`, `studyDayStart/End`, `cardIdOf`, `Settings`, and the fixtures `makeWord`, `makeCard`, `makeEvent`.
- Produces:
  ```ts
  // session.ts
  export interface SessionCounts { reviews: number; newWords: number; production: number }
  export interface DailySession { queue: QueueItem[]; doneToday: number; newToday: number; counts: SessionCounts }
  // stats.ts
  export interface TodayStats { reviewed: number; newWords: number; rememberedPct: number | null }
  export function todayStats(input: { cards: readonly CardState[]; todayEvents: readonly ReviewLog[]; now: Date }): TodayStats;
  export interface TomorrowPreview { reviews: number; newCards: number }
  export function tomorrowPreview(input: { words: readonly Word[]; cards: readonly CardState[]; settings: Settings; now: Date }): TomorrowPreview;
  // placement.ts
  export function placementBatch(words: readonly Word[], cards: readonly CardState[], size?: number): Word[]; // default 50
  // src/db/dailySession.ts (added)
  export interface TodaySummary { session: DailySession; stats: TodayStats; tomorrow: TomorrowPreview }
  export function loadTodaySummary(db: AppDb, words: readonly Word[], now: Date): Promise<TodaySummary>; // one 'r' transaction over cards, events, meta
  ```

**Rules:**
- **Budgets:** the ES→EN budget = `max(0, newPerDay − ES→EN cards with introducedAt ≥ start)`, and the EN→ES budget is computed the same way. In the step-6 walk, a new item uses up its own direction's budget, after burying. `newToday` stays the total of both.
- **`counts`:**
  - `reviews` = queue items with `!isNew`;
  - `newWords` = new items with direction `'es-en'`;
  - `production` = new items with direction `'en-es'`.
- **`todayStats`:**
  - `reviewed` = distinct card IDs with a live `review` event at or after the study-day start;
  - `newWords` = ES→EN cards with `introducedAt` ≥ start;
  - `rememberedPct` = `Math.round(100 × cardsWhoseFirstLiveReviewTodayIsGoodOrEasy / reviewed)`, or `null` when `reviewed` is 0.
- **`tomorrowPreview`:** `buildDailySession({ words, cards, todayEvents: [], settings, now: studyDayEnd(now) })`. Then `reviews` = `counts.reviews` and `newCards` = `counts.newWords + counts.production`.
- **`placementBatch`:** words whose ES→EN *and* EN→ES cards have no row, sorted by `freqRank`, first `size`.

- [ ] **Step 1: Write the failing tests**

```ts
// session.test.ts (new cases; NOW and `words` as in the existing file)
it('EN→ES unlocks no longer take ES→EN slots', () => {
  // words[0..9] es-en: Review state, passedAt yesterday, due in 5 days → 10 unlocked en-es candidates
  const s = buildDailySession({ words, cards, todayEvents: [], settings: S, now: NOW });
  expect(s.queue.filter((q) => q.isNew && q.direction === 'es-en')).toHaveLength(10);
  expect(s.queue.filter((q) => q.isNew && q.direction === 'en-es')).toHaveLength(10);
  expect(s.counts).toEqual({ reviews: 0, newWords: 10, production: 10 });
});
it('each direction stops at newPerDay minus its own introductions today', () => {
  // 3 es-en cards introduced today (+ their reviews today), 2 en-es introduced today, 10 unlocked en-es candidates
  // → newWords 7, production 8
});
it('counts match the queue', () => { /* reviews = due + later items; newWords/production by direction */ });
// stats.test.ts
it('rememberedPct uses each card first live review today', () => {
  // card A: again then good today → not remembered; card B: good → remembered
  expect(todayStats({ cards, todayEvents, now: NOW })).toEqual({ reviewed: 2, newWords: 2, rememberedPct: 50 });
});
it('undone reviews do not count; no reviews → null', () => {
  expect(todayStats({ cards: [], todayEvents: [], now: NOW }).rememberedPct).toBeNull();
});
it('tomorrowPreview counts tomorrow’s due reviews and both new budgets', () => {
  // one Review card due tomorrow 10:00, newPerDay 10, 30 words, no unlocks → { reviews: 1, newCards: 10 }
});
// placement.test.ts
it('returns the next words with no progress, by frequency, up to size', () => {
  // words ranks 1–60; rank 1 has an es-en row, rank 2 only an en-es row → batch starts at rank 3, length 50
  expect(placementBatch(words, cards).map((w) => w.freqRank)[0]).toBe(3);
  expect(placementBatch(words, cards, 5)).toHaveLength(5);
});
// dailySession.test.ts
it('loadTodaySummary returns session, stats and tomorrow in one read', async () => {
  // grade words[0] good at NOW → summary.stats.reviewed 1, summary.session.counts.newWords 9, summary.tomorrow.newCards ≥ 9
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/domain src/db/dailySession.test.ts`
Expected: FAIL (`counts` undefined; `stats.ts` and `placement.ts` not found).

- [ ] **Step 3: Implement per the rules above**

If an existing session test assumed a shared budget, update it to the per-direction rule and name it in the commit body.

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/domain src/db && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain src/db
git commit -m "feat(domain): per-direction new budgets, today counts, stats, placement batch"
```

---

### Task 2: Audio player

**Files:**
- Create: `src/audio/player.ts`, `src/audio/player.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface AudioPlayer {
    ensureCached(url: string): Promise<boolean>;
    play(url: string, opts?: { slow?: boolean }): Promise<void>;
    prefetch(urls: readonly string[]): void;
  }
  export function createAudioPlayer(deps?: { audio?: HTMLAudioElement; fetchFn?: (url: string) => Promise<Response>; cachesApi?: CacheStorage }): AudioPlayer;
  export function clipUrl(file: string): string; // `/audio/${file}`
  export const AUDIO_CACHE = 'audio';
  export const SLOW_RATE = 0.75;
  ```

**Rules:**
- **`createAudioPlayer`:**
  - defaults: a new `Audio()` with `crossOrigin = 'anonymous'`, plus the global `fetch` and `caches`;
  - it fills an in-memory `cached: Set<string>` from `(await caches.open(AUDIO_CACHE)).keys()` (store the pathnames), fire and forget;
  - if `caches` is unavailable, everything degrades to plain network playback.
- **`ensureCached`:**
  - true at once if the URL is in `cached`;
  - else `fetchFn(url)`; only `res.ok && res.status === 200 && res.headers.get('content-type')?.startsWith('audio/mpeg')` leads to `await cache.put(url, res)`, adding the URL to `cached` and returning true;
  - anything else, including a thrown fetch, returns false.
- **`play`:**
  - if the URL is in `cached`: set `audio.src` and `audio.playbackRate` (1 or `SLOW_RATE`), then `return audio.play()` **synchronously**, with no `await` before it;
  - else `await ensureCached(url)` and then play;
  - if that returns false, reject with `Error('Audio unavailable')`.
- **`prefetch`:** sequential workers, 3 at a time, over the URLs not yet in `cached`. Errors are swallowed.

- [ ] **Step 1: Write the failing tests** (jsdom; stub `cachesApi` as a `Map`-backed fake with `open().put/match/keys`; stub `audio` as `{ src: '', playbackRate: 1, play: vi.fn(() => Promise.resolve()) }`)

```ts
it('does not store a text/html 200 (SPA fallback) or a 404', async () => {
  expect(await p.ensureCached('/audio/a.mp3')).toBe(false); // fetch → 200 text/html
  expect(await p.ensureCached('/audio/b.mp3')).toBe(false); // fetch → 404
  expect(store.size).toBe(0);
});
it('stores an audio/mpeg 200 and then plays synchronously', async () => {
  expect(await p.ensureCached('/audio/c.mp3')).toBe(true);
  void p.play('/audio/c.mp3');
  expect(audio.play).toHaveBeenCalledTimes(1); // no await between call and assertion
});
it('slow sets playbackRate 0.75, normal resets to 1', async () => {});
it('an uncached clip is fetched, cached, then played; unavailable rejects', async () => {
  await expect(p.play('/audio/missing.mp3')).rejects.toThrow('Audio unavailable');
});
it('prefetch caches each url once, at most 3 in flight', async () => {});
it('clipUrl', () => expect(clipUrl('abc.mp3')).toBe('/audio/abc.mp3'));
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/audio`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/audio/player.ts` per the rules**

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/audio && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/audio
git commit -m "feat(audio): clip player that caches only audio/mpeg and plays inside the tap"
```

---

### Task 3: App shell, data provider, shared UI, Today screen

**Files:**
- Modify: `package.json` (add `react-router@^8.5.1`), `src/main.tsx`, `src/app/App.tsx`, `src/app/App.test.tsx`, `e2e/shell.spec.ts`
- Create: `src/app/AppDataProvider.tsx`, `src/app/appData.ts`, `src/ui/HeaderBubble.tsx`, `src/ui/Button.tsx`, `src/ui/StatPanel.tsx`, `src/features/today/TodayScreen.tsx`, `src/features/today/TodayScreen.test.tsx`, `src/test/appData.ts` (test helper)

**Interfaces:**
- Consumes:
  - `loadTodaySummary` (Task 1); `createAudioPlayer`, `clipUrl` (Task 2);
  - from 2a: `createDb`, `getDeviceId`, `getSettings`, `createSchedulerPool`, `loadWords`, `ActionContext`.
- Produces:
  ```ts
  // appData.ts
  export interface AppData { db: AppDb; words: Word[]; settings: Settings; ctx: ActionContext; player: AudioPlayer }
  export function openAppData(): Promise<AppData>; // createDb('sfc'), getDeviceId, getSettings, pool.ensure([settings.retention]), loadWords(), createAudioPlayer()
  // AppDataProvider.tsx
  export function AppDataProvider(props: { children: ReactNode; open?: () => Promise<AppData> }): JSX.Element;
  export function useAppData(): AppData; // throws outside the provider
  // App.tsx
  export default function App(props?: { open?: () => Promise<AppData> }): JSX.Element; // BrowserRouter + provider + Routes
  export function AppRoutes(): JSX.Element; // <Routes>: '/' Today, '/review' Review, '/placement' Placement, '*' → <Navigate to="/" />
  // ui
  export function HeaderBubble(props: { height: 176 | 210; children: ReactNode }): JSX.Element; // bg-header, rounded-b-bubble, shadow-bubble, pt includes env(safe-area-inset-top)
  export function Button(props: { variant: 'primary' | 'secondary'; onClick?: () => void; disabled?: boolean; children: ReactNode; className?: string }): JSX.Element; // 58px, rounded-control, press scale .96
  export function StatPanel(props: { items: [StatItem, StatItem, StatItem] }): JSX.Element; // StatItem = { value: string; label: string; tone: 'primary' | 'accent' | 'ink' }
  // src/test/appData.ts (tests only)
  export function testAppData(opts?: { words?: Word[]; settings?: Partial<Settings>; player?: AudioPlayer }): Promise<AppData>; // fake-indexeddb DB with a unique name, real pool, stub player
  ```

**Behaviour:**
- **Provider states:**
  - *Loading*: a full-screen `bg` with "Loading…" (14 `muted`, centred).
  - *Error*: "Couldn't load the word list. Check your connection and try again." with a **Retry** primary button that calls `open` again.
- **Placeholder routes:** `ReviewScreen` and `PlacementScreen` arrive in Tasks 5 and 6, so this task routes `/review` and `/placement` to a temporary `<Navigate to="/" />`. Tasks 5 and 6 replace them.
- **TodayScreen:**
  - It loads `loadTodaySummary(db, words, new Date())` on mount and on `visibilitychange` → visible.
  - Today state when `counts` sum > 0, Done state otherwise. Copy and layout as spec §5.1 and mockups `G-Today` / `G-Done2b`. The date uses `toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })`, giving "Thursday, 12 November".
  - The tomorrow line pluralises, e.g. "Tomorrow: 1 review and 10 new" / "Tomorrow: 24 reviews and 10 new".
  - **Start review:**
    - if `settings.autoplay` and the first queue item is ES→EN with `word.audio`, call `player.play(clipUrl(first.word.audio.word))` synchronously, catching and ignoring the rejection;
    - then `navigate('/review', { state: { autoplayed: true } })`.
  - **Skip words I know** goes to `/placement`.
- **`main.tsx`:** renders `<App />` (keep the theme sync).

- [ ] **Step 1: Install and write the failing tests**

```bash
npm install react-router@^8.5.1
```
```tsx
// TodayScreen.test.tsx (render with <AppDataProvider open={() => Promise.resolve(data)}><MemoryRouter><AppRoutes/></MemoryRouter></AppDataProvider>)
it('shows the three counts and Start review with fresh progress', async () => {
  // 30 words, default settings → "10" new words, "0" reviews, "0" production
  expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Start review/ })).toBeEnabled();
});
it('shows Done with stats and the tomorrow line when nothing is left', async () => {
  // newPerDay 0, no cards → "Done for today", remembered "–", "Tomorrow: 0 reviews and 0 new"
});
it('Start review plays the first ES→EN word synchronously when autoplay is on', async () => {
  // stub player.play; click Start → play called once with '/audio/<word.audio.word>' before navigation
});
it('Retry recovers after a failed first load', async () => {
  // open rejects once, then resolves → error text shown, click Retry → "Today" heading
});
// App.test.tsx: replace the old shell-heading test with: renders "Loading…" first, then Today, with an injected open().
```
`e2e/shell.spec.ts`: replace the `name: 'Spanish Flash Cards'` heading assertions with `name: 'Today'` (level 1), keeping every other assertion.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/app src/features/today`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `appData.ts`, `AppDataProvider.tsx`, the `src/ui` parts, `TodayScreen.tsx`, the routes in `App.tsx`, and `main.tsx`**

- [ ] **Step 4: Verify**

Run: `npm test && npm run typecheck && npm run lint && npm run format:check && npm run build && npx playwright test e2e/shell.spec.ts e2e/theme.spec.ts e2e/pwa.spec.ts`
Expected: all pass. The initial JS stays under 200 KB gzipped (check the `vite build` output).

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json src e2e/shell.spec.ts
git commit -m "feat(app): router, data provider, shared UI and the Today/Done screen"
```

---

### Task 4: Card and swipe

**Files:**
- Create: `src/features/review/swipe.ts`, `src/features/review/swipe.test.ts`, `src/features/review/Card.tsx`, `src/features/review/Card.test.tsx`, `src/features/review/card.css` (only the 3D-flip and motion rules Tailwind can't express: `perspective`, `backface-visibility`, `transform-style`, the reduced-motion override)

**Interfaces:**
- Consumes: `QueueItem` (2a), `clipUrl` (Task 2).
- Produces:
  ```ts
  // swipe.ts
  export type SwipeDir = 'left' | 'right' | 'up';
  export function decideSwipe(m: { dx: number; dy: number; vx: number; width: number; height: number; allowUp: boolean }): SwipeDir | null;
  export function useSwipe(opts: { allowUp: boolean; disabled: boolean; onSwipe(dir: SwipeDir): void; onTap(): void }): {
    bind: { onPointerDown; onPointerMove; onPointerUp; onPointerCancel };
    style: CSSProperties; // drag translate/rotate while dragging, spring-back transition otherwise
  };
  // Card.tsx
  export type CardExit = SwipeDir | null;
  export function Card(props: {
    item: QueueItem;
    flipped: boolean;
    exit: CardExit;            // animates out when set
    frontHint: string;         // "Tap to reveal" | "Tap to check the meaning"
    allowUp: boolean;
    disabled: boolean;         // ignore gestures while a save is in flight
    onFlip(): void;
    onSwipe(dir: SwipeDir): void;
    onPlay(url: string, slow: boolean): Promise<void>;
  }): JSX.Element;
  ```

**`decideSwipe` rules:** see spec §6.2 and Global Constraints. The horizontal rule applies when `|dx| ≥ |dy|`. Down never commits.

**Card rules:**
- **Faces:** per spec §5.2.
  - The ES→EN front shows a speaker. The EN→ES front has no speaker; its back has the word speaker in the top row.
  - The example panel has its own speaker (`aria-label="Play example"`).
  - No speakers render when `item.word.audio` is undefined.
- **Speakers:**
  - pointerdown starts a 500 ms timer. A release before 500 ms calls `onPlay(url, false)`; at or after 500 ms it calls `onPlay(url, true)`.
  - A rejected `onPlay` shows "Audio unavailable" (12/600 `muted`) beside that button for 3 s.
  - Speaker buttons stop pointer propagation so they never flip or swipe the card.
- **Tap target:** the face's full-size `<button>` is labelled "Reveal the answer" (front) / "Show the Spanish side" (back).
- **Gestures:** `useSwipe` handles drag, tap and commit. It calls `onTap` for moves under 8 px and `onSwipe` on commit. The card has `touch-action: none`.

- [ ] **Step 1: Write the failing tests**

```ts
// swipe.test.ts (width 342, height 430)
it.each([
  [{ dx: 103, dy: 0, vx: 0 }, 'right'],   // > 0.3 × 342 = 102.6
  [{ dx: 102, dy: 0, vx: 0 }, null],
  [{ dx: -103, dy: 10, vx: 0 }, 'left'],
  [{ dx: 20, dy: 0, vx: 0.51 }, 'right'], // flick
  [{ dx: 0, dy: -108, vx: 0 }, 'up'],     // > 0.25 × 430 = 107.5
  [{ dx: 0, dy: -107, vx: 0 }, null],
  [{ dx: 0, dy: 300, vx: 0 }, null],      // down never commits
])('decideSwipe %o → %s', (m, dir) => {
  expect(decideSwipe({ ...m, width: 342, height: 430, allowUp: true })).toBe(dir);
});
it('allowUp false ignores up', () => {
  expect(decideSwipe({ dx: 0, dy: -200, vx: 0, width: 342, height: 430, allowUp: false })).toBeNull();
});
```
```tsx
// Card.test.tsx
it('ES→EN front shows article, lemma (lang=es), level chip, speaker, and "Tap to reveal"', () => {});
it('back shows "el hermano · noun, masculine / la hermana", translations, enNote, example and topic', () => {});
it('EN→ES front shows the translations and no speaker', () => {});
it('irregular-form card back shows the formOf description', () => {});
it('a word without audio renders no speaker buttons', () => {
  expect(screen.queryByRole('button', { name: /Play/ })).toBeNull();
});
it('speaker tap plays at normal speed; long press (≥500 ms, fake timers) plays slow', () => {});
it('a rejected play shows "Audio unavailable" for 3 s', async () => {});
it('tapping the card calls onFlip; tapping the speaker does not', () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/features/review`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `swipe.ts`, `card.css` and `Card.tsx`**

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/features/review && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/review
git commit -m "feat(review): card faces, speakers, swipe decision and gesture hook"
```

---

### Task 5: Review screen and session hook

**Files:**
- Create: `src/features/review/useDailySession.ts`, `src/features/review/GradeBar.tsx`, `src/features/review/ReviewScreen.tsx`, `src/features/review/ReviewScreen.test.tsx`
- Modify: `src/app/App.tsx` (the `/review` route)

**Interfaces:**
- Consumes:
  - `useAppData` (Task 3); `Card`, `SwipeDir` (Task 4); `clipUrl` (Task 2);
  - from 2a: `loadDailySession`, `gradeCard`, `markWordKnown`, `undoLast`, `Rating`, `QueueItem`.
- Produces:
  ```ts
  export interface DailySessionApi {
    status: 'loading' | 'ready';
    queue: QueueItem[];         // fresh from the db after every action
    doneToday: number;
    busy: boolean;              // an action is in flight; further calls are ignored
    error: string | null;       // "Couldn't save. Try again." after a rejected write
    canUndo: boolean;           // actions this visit > 0
    grade(item: QueueItem, rating: Rating, answerMs: number): Promise<boolean>; // false if ignored or failed
    knowIt(item: QueueItem): Promise<boolean>;
    undo(): Promise<string[]>;  // card ids restored; the first restored id is pinned to the front of `queue`
    reload(): Promise<void>;
  }
  export function useDailySession(): DailySessionApi;
  export function GradeBar(props: { mode: 'grade' | 'next'; isNew: boolean; disabled: boolean; onGrade(dir: SwipeDir): void; onNext(): void; onKnowIt(): void }): JSX.Element;
  ```

**Screen behaviour:**
- **Displayed card:**
  - `ReviewScreen` holds `shown: QueueItem | null`, `flipped`, `exit` and `pendingNext` (the Forgot-on-front state).
  - `shown` advances to `queue[0]` only after both the exit animation (330 ms, or 0 ms under reduced motion) and the action have finished.
- **Grading, per spec §6.1:**

  | Input on `shown` | Rating | Then |
  |---|---|---|
  | swipe/button right | `good` | exits right |
  | swipe/button up | `easy` | exits up |
  | left on the front | `again` | sets `flipped` and `pendingNext`; no exit yet |
  | left on the back | `again` | exits left |
  | Next card, or any swipe/tap while `pendingNext` | (none) | exits left with no grade |
  | "I already know this" (new cards) | `knowIt` | exits up |

  `answerMs` = the time from when `shown` appeared to the grade.
- **Save failure:** if an action returns false with `error` set, the card returns to centre (`exit = null`) and the banner shows "Couldn't save. Try again." above the grade row.
- **Header:** back (`aria-label="End session"`) goes to `/`. Undo (`aria-label="Undo last grade"`) is disabled when `!canUndo`; after an undo, `shown` = the pinned card, unflipped, with `pendingNext` false. "N of M" = `doneToday + 1` of `doneToday + queue.length`, and the progress bar is at `(N − 1) / M`.
- **Ending:** when the queue is empty after an action, navigate to `/`. On mount with an empty queue, `<Navigate to="/" />`.
- **Autoplay** (`settings.autoplay`): when an ES→EN `shown` appears, or an EN→ES card flips to its back, call `player.play(clipUrl(word.audio.word))` and ignore any rejection. Skip it for the first card when `location.state?.autoplayed`.
- **Prefetch:** after the first load, `player.prefetch` the word and example clips of the first 50 queue items.
- **Day change:** `reload()` on `visibilitychange` → visible (Review Focus 2).

- [ ] **Step 1: Write the failing tests** (real 2a code on fake-indexeddb via `testAppData`, `MemoryRouter` at `/review`, `prefers-reduced-motion` mocked to `reduce` so exits are instant, stub player)

```tsx
it('Knew it grades good and shows the next card', async () => {
  // 30 words → click "Knew it" → 1 review event (rating good) for words[0]:es-en; heading shows words[1].lemma; "2 of 10"
});
it('Forgot on the front flips, records again, then Next card moves on without a second grade', async () => {
  // click Forgot → caption "Marked as forgotten. It comes back later today."; events: 1 (again); click "Next card" → still 1 event, next lemma shown
});
it('Forgot on the back exits immediately', async () => {});
it('a double tap grades once and the next card is not graded (Review Focus 1)', async () => {
  // fire two clicks on "Knew it" synchronously → exactly 1 review event, for words[0] only
});
it('Undo is disabled at visit start and restores the previous card on its front', async () => {
  // grade words[0] → click undo → no live events; words[0] lemma shown with "Tap to reveal"; undo disabled again
});
it('"I already know this" appears only on new cards and marks both directions', async () => {});
it('a rejected write shows the save banner and keeps the card', async () => {
  // ctx.pool.get throws → "Couldn't save. Try again." visible, same lemma shown, 0 events
});
it('the last card navigates to Today; an empty queue redirects', async () => {});
it('reloads the queue when the page becomes visible after 04:00 (Review Focus 2)', async () => {
  // vi.setSystemTime(day1 23:00) → grade; set time to day2 04:30, dispatch visibilitychange → counter resets to "1 of …"
});
it('autoplay plays the ES→EN word on arrival but not the first card after Start', async () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/features/review/ReviewScreen.test.tsx`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `useDailySession.ts`, `GradeBar.tsx` and `ReviewScreen.tsx`, and route `/review`**

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npm run typecheck && npm run lint && npm run format:check`
Expected: PASS, with pristine output (no act() warnings).

- [ ] **Step 5: Commit**

```bash
git add src/features/review src/app/App.tsx
git commit -m "feat(review): review screen with grading, undo, know-it, autoplay and save errors"
```

---

### Task 6: Placement screen

**Files:**
- Create: `src/db/placement.ts`, `src/db/placement.test.ts`, `src/features/placement/PlacementScreen.tsx`, `src/features/placement/PlacementScreen.test.tsx`
- Modify: `src/app/App.tsx` (the `/placement` route)

**Interfaces:**
- Consumes: `placementBatch` (Task 1), `Card` / `SwipeDir` (Task 4), `markWordKnown` / `undoLast` (2a), `useAppData` (Task 3).
- Produces: `export function loadPlacementBatch(db: AppDb, words: readonly Word[], size?: number): Promise<Word[]>` (reads `db.cards.toArray()`, then calls `placementBatch`).

**Behaviour** (spec §5.3, mockup `G-Placement`):
- The batch is loaded once on mount. Each item is shown as an ES→EN `QueueItem` with `isNew: true`, the hint "Tap to check the meaning", and `allowUp: false`.
- **Header:** "Skip words I know", "N of K" (K = batch length), back (`aria-label="Back to today"`) and undo (`aria-label="Undo last answer"`).
- **Answers:**
  - Right (swipe or *I know it*) calls `markWordKnown(ctx, id, 'placement', new Date())`, then the card exits right.
  - Left (swipe or *Don't know*) writes nothing; the card exits left.
  - Answers are serialised like the review screen.
- **Undo:** steps back one card. If that step was *I know it*, call `undoLast`. It's disabled on the first card.
- **End:** "Marked K words as known." with **Back to today**. With an empty batch: "Every word has been seen already."
- **Autoplay:** each arriving card (when `settings.autoplay`), plus a prefetch of the batch's word clips.

- [ ] **Step 1: Write the failing tests**

```ts
// src/db/placement.test.ts
it('loadPlacementBatch skips words with progress', async () => { /* grade words[0] → batch starts at words[1] */ });
```
```tsx
// PlacementScreen.test.tsx
it('I know it marks both directions known; Don’t know writes nothing', async () => {});
it('undo after I know it removes the mark and shows that card again', async () => {});
it('shows the end panel with the count, and the empty message when no words are left', async () => {});
it('up swipe and the Easy path do not exist here', () => {
  expect(screen.queryByRole('button', { name: /Easy/ })).toBeNull();
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/db/placement.test.ts src/features/placement`
Expected: FAIL.

- [ ] **Step 3: Implement it, and route `/placement`**

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/db/placement.ts src/db/placement.test.ts src/features/placement src/app/App.tsx
git commit -m "feat(placement): skip words I know"
```

---

### Task 7: E2E, delete the audio check page, docs

**Files:**
- Create: `e2e/review.spec.ts`, `e2e/review-offline.spec.ts` (`chromium-offline` project: matches `/offline\.spec/`)
- Delete: `public/audio-check.html`, `e2e/audio-offline.spec.ts` (its assertions move to `review-offline.spec.ts`)
- Modify: `PLAN.md`, `docs/superpowers/specs/2026-11-11-visual-design-design.md` §3.4, `CLAUDE.md`

**Interfaces:** consumes the screens from Tasks 3–6. Selectors use roles and labels only.

- [ ] **Step 1: Write the e2e specs**

`e2e/review.spec.ts` (`iphone` project):
```ts
test('a full session: Today → grade by button and by swipe → back on Today', async ({ page }) => {
  // goto '/', expect heading "Today", note the "new words" count (10)
  // click Start review → "1 of 10"; click "Knew it" → "2 of 10"
  // drag the card ≥ 40% of its width to the right with page.mouse (down, move in 5 steps, up) → "3 of 10"
  // click back → Today shows new words 8
});
test('placement: three words marked known disappear from review', async ({ page }) => {
  // goto '/', click "Skip words I know", click "I know it" ×3 (note the lemmas), back → Start review → none of the 3 lemmas appear among the first 7 cards
});
test('reduced motion: the next card appears with no transition', async ({ page }) => {
  // page.emulateMedia({ reducedMotion: 'reduce' }); start review; click Knew it; the card element's computed transition-duration is "0s"
});
test.describe('smallest iPhone width', () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test('review card wraps long text with no horizontal scroll (Review Focus 4)', async ({ page }) => {
    // start review, flip; scrollWidth − clientWidth === 0 on the document
  });
});
```
`e2e/review-offline.spec.ts` (ported from `audio-offline.spec.ts`; keep its `dist/sw.js` assertions, including `"content-type":\s*"audio\/mpeg"`):
```ts
test('after one online review, the app reloads offline and plays a cached clip', async ({ page, context }) => {
  // goto '/', wait for the SW controller, Start review (prefetch caches clips), wait until caches.open('audio') has ≥ 2 keys
  // context.setOffline(true); reload → heading "Today"; Start review → card shown
  // in-page: fetch(cachedUrl) → 200; fetch(cachedUrl, { headers: { Range: 'bytes=0-1' } }) → 206 with 2 bytes
});
test('a cached clip plays within the tap, and play errors are shown', async ({ page }) => {
  // reuse the init-script spies from the old spec (slow caches.open, HTMLMediaElement.play spy)
  // tap the card speaker → play called < 200 ms after the click; with playError 'NotAllowedError' → "Audio unavailable" visible
});
```

- [ ] **Step 2: Run e2e**

Run: `npm run build && npx playwright test`
Expected: all pass (the first navigation may reset once on this machine; rerun before debugging).

- [ ] **Step 3: Delete `public/audio-check.html` and `e2e/audio-offline.spec.ts`; rerun the offline project**

Run: `npx playwright test --project=chromium-offline`
Expected: PASS.

- [ ] **Step 4: Update the docs**
- **`PLAN.md`:**
  - §1 "Daily queue order": item 2 now reads "capped per direction: new ES→EN cards at new-per-day minus ES→EN cards introduced today, and new EN→ES cards likewise".
  - §11: the new-card cadence question is resolved (2026-11-12: separate budget per direction, same number).
  - §7 Phase 2: mark 2b done; in "Carried over", mark these done:
    - the `cache.put` player note;
    - one action at a time;
    - one grade at a time;
    - deleting `audio-check.html`.
  - Leave "rebuild the `ActionContext` after `saveSettings`" open, re-labelled **For 2c**, because 2b has no settings UI.
  - Keep "Retest offline playback in the installed Home Screen app" open, as a manual step.
- **Visual spec §3.4:** "Today and the placement sort are designed in the mockups (`G-Today`, `G-Placement`). Until Phases 3 and 4, Done drops the streak panel and Keep practicing (`G-Done2b`)."
- **`CLAUDE.md` "Where things live":**
  - add `src/app/` (router, data provider), `src/features/<screen>/`, `src/ui/` (shared parts) and `src/audio/player.ts` (cache only `audio/mpeg`; `play()` synchronously inside the tap);
  - remove the `audio-check.html` sentence.

- [ ] **Step 5: Verify everything and commit**

Run: `npm test && npm run typecheck && npm run lint && npm run format:check && npm run build && npx playwright test`
Expected: all pass.

```bash
git add -A e2e public PLAN.md CLAUDE.md docs/superpowers/specs/2026-11-11-visual-design-design.md
git commit -m "test(e2e): review, placement and offline audio; remove audio-check page; docs"
```

- [ ] **Step 6: Ask before merging**

A push to `main` deploys. After the merge, the user does the manual iPhone checks: the installed app works offline in airplane mode after a force-quit, and the swipe feel is right.
