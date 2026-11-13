# Phase 2b: Review — Design

> Status: **Approved in brainstorming, spec under review** · 2026-11-12
> Implements: `PLAN.md` §7 Phase 2, plan **2b** (review screen, audio, Today, placement sort, delete `audio-check.html`), plus the 2a carry-overs and the new-card cadence decision.
> Builds on: Phase 2a (`src/domain/`, `src/db/`, `src/data/words.ts`) and the visual spec `docs/superpowers/specs/2026-11-11-visual-design-design.md`.
> Mockups: https://claude.ai/artifact/WRE2azvjqiRWwbwJjYfbhG, row **G · Pizarra viva**: `G-Card`, `G-Today (2b)`, `G-Done (2b)`, `G-Placement (2b)`.

## 1. Goal

The first build I actually use. I open the installed app on my iPhone, see what is due today, review the cards with swipes or buttons and audio, and land on "Done for today". All of this works offline. Phase 2's gate still applies: daily reviews offline on the iPhone for a week without issues. 2c (word list, settings, export/import, install sheet) is needed before that gate closes.

## 2. Decisions

| Area | Decision |
|---|---|
| New-card budget | **Separate per direction, same number.** `newPerDay` caps new ES→EN cards and, separately, new EN→ES cards. Each direction is counted against the cards of that direction introduced today. One setting, no new one. This resolves PLAN §11 "New-card cadence". |
| Today screen | Counts plus a Start button: *reviews*, *new words*, *production*. It shows the Done summary when nothing is left. |
| Placement sort | "Skip words I know". The next 50 words with no progress, in frequency order, can be run again any time. Right = word-level mark-known (`mode: 'placement'`). Left = nothing is written. |
| Navigation | No tab bar until 2c. Routes: `/` (Today/Done), `/review`, `/placement`. |
| Routing | React Router 8, library mode (`BrowserRouter`). |
| Swipe and motion | **Pointer Events + CSS transitions, no gesture or animation library.** A pure `decideSwipe` function holds the thresholds. |
| State | One `useDailySession` hook per screen visit over 2a's functions. No Zustand. |
| Done screen | G-Done without the streak panel (Phase 4) and without "Keep practicing" (Phase 3). "Back to today" becomes "Skip words I know". |

## 3. Domain changes (`src/domain/`)

- **`buildDailySession`**:
  - **Budgets:** separate new-card budgets. The ES→EN budget is `max(0, newPerDay − ES→EN cards with introducedAt today)`, and the EN→ES budget is computed the same way. Ordering, burying and unlock rules stay as they are. Each candidate draws from its own direction's budget, applied after burying as today.
  - **New `counts` field:** `DailySession` gains `counts: { reviews: number; newWords: number; production: number }`:
    - `reviews` = queue items that aren't new (due plus later-today learning);
    - `newWords` = new ES→EN items;
    - `production` = new EN→ES items.
- **New `src/domain/stats.ts`:**
  - `todayStats({ cards, todayEvents, now }): { reviewed: number; newWords: number; rememberedPct: number | null }`:
    - `reviewed` = distinct cards with a live review today;
    - `newWords` = ES→EN cards introduced today;
    - `rememberedPct` = the share of cards whose **first** live review today was good or easy, rounded, or `null` when there were no reviews.
  - `tomorrowPreview({ words, cards, settings, now }): { reviews: number; newCards: number }`. It runs `buildDailySession` with `now` = the start of the next study day and no events, then sums the counts. `newCards` = `newWords + production`.
- **New `src/domain/placement.ts`:** `placementBatch(words, cards, size = 50): Word[]` returns words with no `CardState` row in either direction, in `freqRank` order.
- **Test fixtures:** existing tests whose expectations change because of the per-direction budget are updated, and the commit says so.

## 4. App structure

```
src/app/App.tsx               router: / → TodayScreen, /review → ReviewScreen, /placement → PlacementScreen
src/app/AppDataProvider.tsx   opens the db, loads words, device id, settings; ensures the scheduler; exposes { db, words, ctx, settings }
src/features/review/          useDailySession.ts, ReviewScreen.tsx, Card.tsx, GradeBar.tsx, swipe.ts (+ tests)
src/features/today/           TodayScreen.tsx (Today and Done states)
src/features/placement/       PlacementScreen.tsx
src/audio/player.ts           clip cache + playback (+ tests)
src/ui/                       HeaderBubble, Button, Chip (only parts used by two or more screens)
```

- **Bootstrap:**
  - `AppDataProvider` runs `createDb()`, `getDeviceId`, `getSettings`, `pool.ensure([settings.retention])` and `loadWords()`, then builds `ActionContext`.
  - While loading, it shows a plain "Loading…" on `bg`.
  - If `loadWords` fails, it shows "Couldn't load the word list. Check your connection and try again." with **Retry**.
  - `ctx` is rebuilt whenever settings change (the 2c hook point; PLAN "For 2b" note).
- **Clock:** UI code reads the clock (`new Date()`) and passes `now` to 2a and the domain. `src/domain/` and `src/db/` stay clock-free.
- **Session hook (`useDailySession`):**
  - **Loading and acting:** it loads with `loadDailySession(db, words, now)`. `grade`, `knowIt` and `undo` each await the 2a action and then reload the session from the db, so the screen never holds its own card state.
  - An action resolves only once the newest reload is in state (a reload superseded by a `visibilitychange` reload commits nothing). If the write succeeds but the reload fails, there is no save error (a retry would write twice): the old queue is kept minus the cards just acted on, and the next action or `visibilitychange` reloads.
  - **One action at a time:** while an action is running, further calls are ignored. This covers double taps (PLAN "For 2b" notes).
  - **Undo scope:** the hook counts the actions of *this visit*. Undo is enabled only when the count is above 0.
  - **After an undo:** the undone card is pinned to the front of the queue, and shown on its front.
- **Today refresh:** Today reloads its counts on mount and on `visibilitychange` to visible, so an app left open across 04:00 rolls over.

## 5. Screens

Measurements, tokens and motion follow the visual spec (§2–§4) and the G mockups. Only behaviour the visual spec doesn't fix is listed here.

### 5.1 Today `/` (mockups `G-Today`, `G-Done (2b)`)

- **Today state** (when `counts` sum to more than 0):
  - **Header bubble:** the date (13/700 `header-muted`, local long format, e.g. "Thursday, 12 November"), "Today" (32/800), and "¡Vamos!" (17/700 `header-muted`, `lang="es"`).
  - **Stats panel:** *reviews* (`primary`), *new words* (`accent-deep`), *production* (`ink`).
  - **Caption:** "Production cards ask for the Spanish, for words you have already learned." (13 `muted`).
  - **Start review:** primary, navigates to `/review`. Its tap also starts the first card's autoplay (see §6.4).
  - **Skip words I know:** secondary, navigates to `/placement`.
- **Done state** (all counts are 0):
  - **Header bubble:** "Done for today" and "¡Hasta mañana!".
  - **Stats panel:** from `todayStats`: reviewed, new words, and remembered (shown as "–" when null).
  - **Tomorrow line:** "Tomorrow: X reviews and Y new", from `tomorrowPreview`, with singular forms for 1.
  - **Skip words I know** (secondary).
  - This is also the state on a fresh install with no reviews done today, for example when `newPerDay` is 0.

### 5.2 Review `/review` (mockup `G-Card`)

- **Header:**
  - back (navigates to `/`; progress is already saved) and undo;
  - "Daily review";
  - "N of M", where N = `doneToday + 1` and M = `doneToday + queue.length` (M can grow when a forgotten card returns);
  - a progress bar at N−1 of M.
- **ES→EN card:**
  - **Front:** level chip, speaker, article (20/500 `muted`), lemma (48/800), and "Tap to reveal".
  - **Back:**
    - "el perro · noun, masculine" (14/600 `muted`), plus " / la perra" when `forms.fem` exists (F2);
    - translations joined with ", " (36/800), with `enNote` under them (14 `muted`) when present;
    - the `formOf.description` line (14 `muted`) for irregular-form cards;
    - the example panel: the Spanish sentence with its own speaker button, the English below;
    - level and topic chips (hidden on cards 360 px tall or shorter; see visual spec §3.1).
- **EN→ES card:**
  - **Front:** level chip, the translations (36/800) with `enNote`, no speaker, and "Tap to reveal".
  - **Back:** the same as an ES→EN back, with the speaker for the word in the top row.
- **Grade row:**
  - Forgot / Knew it / Easy, with the caption "Swipe left, right or up. No need to flip first."
  - On new cards only, a quiet text button **"I already know this"** (13/700 `primary`, at least 44 px tall) sits under the caption.
- **After Forgot on the front:** the row becomes **Next card**, with the caption "Marked as forgotten. It comes back later today."
- **Ending:**
  - When the queue becomes empty, the screen navigates to `/`.
  - Opening `/review` with an empty queue redirects to `/`.
- **Save errors:** if an action rejects, an inline banner above the grade row says "Couldn't save. Try again." The card stays in place and the action can be repeated.

### 5.3 Placement `/placement` (mockup `G-Placement`)

- **Header:**
  - back and undo (this visit);
  - "Skip words I know";
  - "N of 50" (or "N of K" when fewer than 50 words remain);
  - the progress bar.
- **Card:** the ES→EN card, with "Tap to check the meaning" on the front.
- **Buttons:** *Don't know* (← `surface` / `accent-deep`) and *I know it* (→ `primary`), with the caption "Swipe right if you know it. Known words skip ahead six months." The up swipe is ignored.
- **Batch:** taken once from `placementBatch` when the screen opens.
  - *I know it* calls `markWordKnown(ctx, id, 'placement', now)`. *Don't know* writes nothing and moves on.
  - Undo steps back one card. If that card was marked known, its mark-known is undone through `undoLast`. Undo is disabled on the first card.
- **End:** a centred panel "Marked K words as known." with **Back to today**. When there are no words left without progress, the panel says "Every word has been seen already."

## 6. Interaction

### 6.1 Grading (F3)

| Where | Input | Effect |
|---|---|---|
| Front | Knew it / swipe right | `grade(good)`, the card exits right |
| Front | Easy / swipe up | `grade(easy)`, the card exits up |
| Front | Forgot / swipe left | `grade(again)`, the card flips, and the row becomes Next card |
| Back after Forgot | Next card / any swipe / tap | The card exits left (no second grade) |
| Back | Forgot / Knew it / Easy (or swipe) | Grade, then exit left / right / up |
| New card, either side | "I already know this" | `markWordKnown(…, 'daily')`, the card exits up |

A tap anywhere on the card (not on the speaker) flips it. The exit animation runs while the action is saving. The next card enters after both have finished. If saving fails, the card returns to the centre and the banner shows.

### 6.2 Swipe (`swipe.ts`)

- `decideSwipe({ dx, dy, vx, width, height, allowUp }): 'left' | 'right' | 'up' | null`:
  - **Horizontal**, when `|dx| ≥ |dy|`: commit when `|dx| > 0.3 × width` or `|vx| > 0.5` px/ms. The direction follows the sign of `dx`.
  - **Up**, when `dy < 0`, `|dy| > |dx|` and `−dy > 0.25 × height`, and only if `allowUp` is true.
  - Otherwise `null`. Downward movement never commits.
- **Pointer handling:**
  - `pointerdown` captures the pointer, and the card follows the finger: translate plus rotate, up to 9° at the commit point.
  - `vx` is measured over the last ~80 ms of moves.
  - Movement under 8 px is a tap, which flips the card.
  - With no commit, the card springs back over 300 ms.
  - The card has `touch-action: none`.
- **Values:** the thresholds come from the visual spec §4 and can be tuned on the iPhone. If tuned, the visual spec is updated in the same change.
- **Reduced motion:** no transitions. The card still follows the finger, but flips, exits and entries are instant.

### 6.3 Undo

- The header undo calls `undoLast` through the hook and is disabled when this visit has no actions.
- After an undo, the hook reloads the queue and pins the undone card to the front, shown on its front with the normal grade row.
- Undo after Forgot on the front restores the card unflipped, with the grade row back.

### 6.4 Audio on the card

- **Autoplay** (when `settings.autoplay`) plays the Spanish word when the Spanish side appears: the front of ES→EN cards when they arrive, and the back of EN→ES cards when flipped.
- **Speaker buttons:** a tap replays at 1×. A press of 500 ms or more plays at 0.75× (`playbackRate`; pitch is preserved). The example panel has its own speaker.
- **iOS unlock:** iOS allows `play()` on an element only after a user gesture has played it once. All playback therefore uses **one shared `<audio crossorigin="anonymous">` element**.
  - With autoplay on, the Start review and Skip words I know taps first call `player.unlock()` (a silent `play()` on the shared element, inside the tap), so later autoplay works even on a fresh install or when the first card is EN→ES.
  - The Start review tap plays the first card's clip synchronously (when it is cached and autoplay is on), which unlocks the element for later autoplay.
  - Today prefetches the first card's word and example clips as soon as its summary loads, so that clip is usually cached by the Start tap.
  - If that fails, the first speaker tap unlocks it.
- **Errors:** a play rejection or a missing clip shows "Audio unavailable" (12/600 `muted`) beside the button for 3 s. Grading is never blocked.

## 7. Audio player (`src/audio/player.ts`)

- **`ensureCached(url): Promise<boolean>`:**
  - If the URL is already in the `audio` cache, it returns true.
  - Otherwise it runs `fetch(url)`, and requires `ok`, status 200 and `content-type: audio/mpeg`. Only then does it `await (await caches.open('audio')).put(url, response)`.
  - Anything else returns false and stores nothing. This follows the PLAN "For 2b" note and spec 1b §5.1.
- **`play(url, { slow }): Promise<void>`:**
  - If the clip is known to be cached (an in-memory set, filled by `ensureCached` and at start-up from `cache.keys()`), it sets `src` and `playbackRate` and calls `play()` synchronously, then returns its promise.
  - Otherwise it awaits `ensureCached`, then plays. On iOS this may reject outside the gesture, which is the "Audio unavailable" path.
- **`unlock(): void`:** called inside a tap. It drops any previous `src` and calls `play()` on the shared element without a source, so nothing is heard; the rejection is caught. WebKit still lifts its user-gesture restriction on the element.
- **`prefetch(urls): void`:** after a session or placement batch loads, it caches the word and example clips of the first 50 items, 3 at a time, skipping cached ones. Failures are silent.
- **URLs:** `/audio/<word.audio.word>` and `/audio/<word.audio.example>`. A word without `audio` has no speaker buttons.
- **Unchanged:** the Workbox audio route (CacheFirst, range requests, `audio/mpeg` header check) stays, because it serves the range requests from the cache.

## 8. Cleanup and docs

- **Delete:** `public/audio-check.html`. Its two e2e tests are ported to the review screen (§9).
- **`PLAN.md`:**
  - §1: the per-direction budget in the queue-order text.
  - §11: the cadence question is resolved.
  - §7 Phase 2: 2b is marked done when finished, the 2b carry-over notes are marked done, and the installed-app offline retest is recorded.
- **Visual spec §3.4:** Today and the placement sort are now designed (mockups `G-Today`, `G-Placement`). Done in 2b drops the streak panel and "Keep practicing" until Phases 4 and 3.
- **`CLAUDE.md` "Where things live":** add `src/app/`, `src/features/`, `src/audio/player.ts` and `src/ui/`. Remove the `audio-check.html` line.

## 9. Testing

- **Unit (Vitest, node env):**
  - `decideSwipe`:
    - the distance thresholds at exactly 30% and 25%;
    - a flick at 0.5 px/ms;
    - down never commits;
    - `allowUp: false` ignores up.
  - `buildDailySession`, per-direction budgets:
    - EN→ES unlocks no longer take ES→EN slots;
    - each direction stops at `newPerDay`;
    - `counts` match the queue.
  - `todayStats`:
    - `rememberedPct` uses each card's first review today;
    - undone reviews don't count;
    - null with no reviews.
  - `tomorrowPreview` and `placementBatch` (skips words with any row; frequency order; `size`).
  - `player` with stubbed `fetch` and `caches`:
    - a `text/html` 200 is not stored;
    - a 404 is not stored;
    - an `audio/mpeg` 200 is stored;
    - `play()` runs synchronously when the clip is cached;
    - `slow` sets `playbackRate` 0.75.
- **Component (Testing Library, jsdom + fake-indexeddb, real 2a code):**
  - Grading from front and back.
  - Forgot on the front, then Next card.
  - A double tap grades once.
  - Undo restores the previous card and is disabled at visit start.
  - "I already know this" appears only on new cards and marks both directions.
  - The placement know / don't-know paths and their undo.
  - Today switches to Done when the queue is empty.
  - The save-error banner shows on a rejected write.
- **E2E (Playwright, `iphone` and `chromium-offline` projects):**
  - A full session: Today, Start, then grade with buttons and with a swipe (mouse drag on the card), then Done. The Today counts change.
  - Placement: mark 3 words known; back on Today, the counts are unchanged and the words are absent from review.
  - Offline, ported from `audio-offline.spec.ts`:
    - after one online review, reload offline: the app loads, a card's clip plays from the cache, and a `Range` fetch of a cached clip returns 206;
    - a cached clip's `play()` runs within 200 ms of the tap, and a rejected `play()` shows "Audio unavailable".
  - `prefers-reduced-motion: reduce`: after a grade, the next card is visible with no transition (computed `transition-duration` is 0s).
  - The existing shell, PWA and theme specs keep passing. The shell spec is updated for the new Today content.
- **Manual (iPhone, installed app):**
  - offline playback after a force-quit in airplane mode;
  - swipe feel (tune the thresholds if needed);
  - then the Phase 2 week of daily use, after 2c.

## 10. Out of scope (2b)

- **2c:** the tab bar, word list, settings screen, export/import, the install sheet and `storage.persist()`.
- **Phase 4:** streak, daily goal and time studied.
- **Phase 3:** typed answers, multiple choice, listening, endless practice and "Keep practicing".
- **Backlog:** icons on cards.
