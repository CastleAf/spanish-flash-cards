# Phase 2c: Words, Settings and Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the MVP. Add a searchable, filterable word list with a detail page and word-level actions, a Settings screen that applies changes live, export/import by event merge, the iOS install help, persistent storage, and dependable offline audio.

**Architecture:**
- Pure word logic (status, leech, search, filters, answer history) goes in `src/domain/words.ts`.
- Dexie work goes in `src/db/`:
  - scoped undo and a second card writer, `rebuildCards`, both through `replayCard`;
  - backup export, parse and merge in `src/db/backup.ts`.
- The app provider grows live settings, the storage-persistence status, and a "save all audio" runner.
- Screens are added under `src/features/words/` and `src/features/settings/`, plus a shared tab bar.

**Tech Stack:** React 19, React Router 8, Tailwind 4 tokens, Dexie 4, ts-fsrs 6.0.0, Vitest 5 + Testing Library + fake-indexeddb, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-13-phase-2c-words-settings-design.md` (read it first). Also: the visual spec `docs/superpowers/specs/2026-11-11-visual-design-design.md` §2–§3, and the mockups https://claude.ai/artifact/WRE2azvjqiRWwbwJjYfbhG (row G: `G-List2c`, `G-WordDetail`, `G-Settings`, `G-Install`).

**Branch:** `phase-2c-words-settings` (exists; spec committed).

## Global Constraints

- **Styling:** Tailwind utilities from `src/design/tokens.css` only. No raw hex or rgba.
  - Shadows: `shadow-bubble`, `shadow-card`, `shadow-button`, `shadow-raised`, `shadow-chip`, `shadow-cta`, `shadow-nav`.
  - Radii: `rounded-bubble` 32, `rounded-card` 28, `rounded-panel` 26, `rounded-list` 24, `rounded-nav` 26, `rounded-nav-item` 20, `rounded-control` 18; chips use `rounded-full`.
- **Accessibility:**
  - Spanish text has `lang="es"`; icon-only buttons have an `aria-label`; touch targets are ≥ 44 px.
  - Status pills carry text.
  - Dialogs use `role="dialog"` with `aria-modal="true"`, move focus in, and return it on close.
- **Writes:**
  - `db.cards` is written only by `appendEvents` and `rebuildCards`, both via `replayCard`.
  - Card changes only go through `src/db/actions.ts`, and Dexie is used only in `src/db/`.
- **Clock:** `src/domain/` and `src/db/` take `now`. UI reads `new Date()`.
- **Tests:**
  - `src/domain/**` and `src/db/**` tests start with `// @vitest-environment node`, and DB tests use `fake-indexeddb/auto` with a unique DB name.
  - Fake only `Date`, never all timers.
- **Word status** = the ES→EN card's `cardStatus`, or `suspended` when the ES→EN card is suspended. Leech = either direction's card has `leech`.
- **Copy:** the exact strings in spec §5–§9 are fixed copy; use them verbatim.
- **Phase gate:** no accent strictness, backup reminder, sync, word editing or part-of-speech filter.
- **Git:** work on `phase-2c-words-settings`. A push to `main` deploys, so ask first.

## Review Focus

1. **Search typed with stray spaces, capitals or accents** (`"  Canción "`, `"CANCION"`) finds *canción*, and an all-spaces query shows every word. Test in Task 1.
2. **Opening `/words/<unknown-id>` from a stale link** (a retired word) shows "This word isn't in the word list." with a link back, and nothing throws. Test in Task 7.
3. **Leaving Settings while "Save all audio" is running** keeps the run going; coming back shows the live progress. Test in Task 4.
4. **Importing valid JSON of the wrong shape** (a top-level array, `events` missing, `events` not an array) gives the right error, and nothing is written. Test in Task 3.
5. **Undo on the detail page after another action landed later** (a review grade, or an imported event with a later `at`) reverts only the word's own action. Test in Task 2.

---

### Task 1: Word logic (domain)

**Files:**
- Create: `src/domain/words.ts`, `src/domain/words.test.ts`

**Interfaces:**
- Consumes: `cardStatus`, `CardStatus` (`src/domain/status.ts`); `liveEvents` (`replay.ts`); `cardIdOf`, `parseCardId` (`ids.ts`); `Word`, `CardState`, `ReviewLog`, `Direction` (`types.ts`); the `Topic` type (`pipeline/taxonomy.ts`).
- Produces:
  ```ts
  export type CardMap = ReadonlyMap<string, CardState>;
  export type StatusFilter = 'all' | 'new' | 'learning' | 'known' | 'leech';
  export interface WordFilter { query: string; status: StatusFilter; level: Word['cefr'] | 'all'; topic: Topic | 'all' }
  export const NO_FILTER: WordFilter; // { query: '', status: 'all', level: 'all', topic: 'all' }
  export function wordStatus(word: Word, cards: CardMap): CardStatus;
  export function isLeech(word: Word, cards: CardMap): boolean;
  export function normalizeForSearch(s: string): string;   // NFD, strip \p{M}, lower-case, collapse whitespace, trim
  export function matchesQuery(word: Word, query: string): boolean;
  export function filterWords(words: readonly Word[], cards: CardMap, f: WordFilter): Word[]; // freqRank order
  export type AnswerLabel = 'Knew it' | 'Forgot' | 'Easy' | 'Marked known' | 'Reset' | 'Suspended' | 'Unsuspended';
  export interface AnswerEntry { at: string; label: AnswerLabel; direction: Direction | 'both' }
  export function recentAnswers(events: readonly ReviewLog[], limit?: number): AnswerEntry[]; // default 10
  ```

**Rules:**
- `matchesQuery`:
  - `q = normalizeForSearch(query)`. An empty `q` matches.
  - The targets are the lemma, `${article} ${lemma}` (when there's an article), `forms.fem`, and each `en` entry, each normalised.
  - A target `t` matches when `t.startsWith(q) || t.includes(' ' + q)`.
- `recentAnswers`:
  - Use `liveEvents`, drop `undo` events, newest first by `(at, id)`.
  - Review labels: `again` → Forgot, `good` → Knew it, `easy` → Easy, with the card's direction.
  - Non-review events with the same `at` and `kind` collapse into one entry with `direction: 'both'`.
  - Take the first `limit`.

- [ ] **Step 1: Write the failing tests**

```ts
it('wordStatus follows the ES→EN card; EN→ES is ignored', () => {
  // es-en Review scheduledDays 30 → 'known'; en-es New → still 'known'; no es-en row → 'new'
});
it('a suspended word is suspended', () => { /* es-en suspended → 'suspended' */ });
it('a word is a leech when either direction is', () => { /* en-es leech: true → true */ });
it.each([['cancion', true], ['  Canción ', true], ['CANCION', true], ['canc', true], ['ancion', false], ['song', true], ['   ', true]])(
  'matchesQuery(canción, %j) → %s', (q, ok) => expect(matchesQuery(cancion, q)).toBe(ok)); // Review Focus 1
it('matches article+lemma, the feminine form and later English words', () => {
  // 'el perro' and 'perro' match perro; 'perra' matches forms.fem; 'catch' matches en ['to take, to catch']
});
it('filterWords combines query, status, level and topic, in freqRank order', () => {});
it('status "leech" filters leeches; NO_FILTER returns every word', () => {});
it('recentAnswers labels, collapses word-level actions, skips undone events, and limits', () => {
  // good(es-en), again(en-es), mark-known×2 same at, an undone review → [Marked known(both), Forgot(en-es), Knew it(es-en)]
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/domain/words.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/domain/words.ts` per the rules**

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/domain && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/words.ts src/domain/words.test.ts
git commit -m "feat(domain): word status, leech, accent-insensitive search, filters and answer history"
```

---

### Task 2: Event IDs, scoped undo, rebuild and word queries (db)

**Files:**
- Modify: `src/db/actions.ts`, `src/db/actions.test.ts`
- Create: `src/db/words.ts`, `src/db/words.test.ts`

**Interfaces:**
- Consumes: `replayCard`, `liveEvents`, the `SchedulerPool` (2a).
- Produces (in `actions.ts`):
  ```ts
  export async function appendEvents(ctx: ActionContext, events: NewEvent[], now: Date): Promise<string[]>; // ids appended (was void)
  export function markWordKnown(ctx, wordId, mode, now): Promise<string[]>;
  export function resetWord(ctx, wordId, now): Promise<string[]>;
  export function setWordSuspended(ctx, wordId, suspended, now): Promise<string[]>;
  export async function undoEvents(ctx: ActionContext, ids: readonly string[], now: Date): Promise<string[]>; // card ids changed; skips ids already undone
  export async function rebuildCards(ctx: ActionContext, cardIds: readonly string[]): Promise<void>;
  ```
- Produces (in `src/db/words.ts`):
  ```ts
  export function loadCardMap(db: AppDb): Promise<Map<string, CardState>>;
  export interface WordDetailData { esEn?: CardState; enEs?: CardState; events: ReviewLog[] }
  export function loadWordDetail(db: AppDb, wordId: string): Promise<WordDetailData>; // one 'r' transaction
  ```

**Rules:**
- `undoEvents` writes one `undo` event per live target. Each carries the target's `cardId` and `undoes: id`, with `mode: 'manual'`. All are written through `appendEvents`.
- `rebuildCards`:
  - Read the events of the given cards first.
  - `pool.ensure` every retention found.
  - Then, in one `rw` transaction, replay each card: `put` it, or `delete` it when replay returns `undefined`.
- Update the doc comment on `appendEvents` ("one of two writers").

- [ ] **Step 1: Write the failing tests**

```ts
// actions.test.ts
it('word actions return the ids they appended', async () => {
  const ids = await markWordKnown(ctx, 'perro-n', 'manual', T0);
  expect(ids).toHaveLength(2);
  expect((await db.events.bulkGet(ids)).every((e) => e?.kind === 'mark-known')).toBe(true);
});
it('undoEvents reverts exactly those events even when a later action exists (Review Focus 5)', async () => {
  const ids = await markWordKnown(ctx, 'perro-n', 'manual', T0);
  await gradeCard(ctx, { wordId: 'gato-n', direction: 'es-en', rating: 'good', mode: 'daily', answerMs: 0 }, T1);
  await undoEvents(ctx, ids, T2);
  expect(await db.cards.get('perro-n:es-en')).toBeUndefined();
  expect(await db.cards.get('gato-n:es-en')).toBeDefined();
});
it('undoEvents skips ids already undone and returns []', async () => {});
it('rebuildCards writes replayed rows and deletes fully undone ones', async () => {
  // add events directly with db.events.bulkAdd (no card rows), rebuildCards → rows equal replayCard; all-undone card → no row
});
// words.test.ts
it('loadCardMap and loadWordDetail return both cards and their events', async () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/db`
Expected: FAIL.

- [ ] **Step 3: Implement**

Existing callers of `appendEvents` that ignore its result need no change. `gradeCard`'s return type is unchanged.

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npm run typecheck`
Expected: PASS (the existing 2a/2b tests are unchanged).

- [ ] **Step 5: Commit**

```bash
git add src/db
git commit -m "feat(db): word actions return event ids; scoped undoEvents; rebuildCards; word queries"
```

---

### Task 3: Backup export, parse and merge

**Files:**
- Create: `src/db/backup.ts`, `src/db/backup.test.ts`

**Interfaces:**
- Consumes: `rebuildCards` (Task 2), `normalizeSettings`, `parseCardId`, `getSettings`, the `ThemePreference` type (`src/design/theme.ts`).
- Produces:
  ```ts
  export interface Backup { app: 'spanish-flash-cards'; format: 1; exportedAt: string; deviceId: string; settings: Settings; theme: ThemePreference; events: ReviewLog[] }
  export async function exportProgress(db: AppDb, deviceId: string, theme: ThemePreference, now: Date): Promise<Backup>;
  export function backupFileName(now: Date): string;              // `spanish-flash-cards-${YYYY-MM-DD local}.json`
  export type ParseResult = { ok: true; backup: Backup } | { ok: false; error: string };
  export function parseBackup(text: string): ParseResult;
  export async function mergeBackupEvents(ctx: ActionContext, backup: Backup): Promise<{ added: number; cardsUpdated: number }>;
  export async function markExported(db: AppDb, now: Date): Promise<void>;   // meta 'lastExportAt'
  export async function getLastExportAt(db: AppDb): Promise<string | null>;
  ```

**Rules (spec §7):**
- **`parseBackup` errors:**
  - Not JSON, not an object, or the wrong `app`/`format`: `"This file isn't a Spanish Flash Cards backup."`
  - Any other problem: `"This backup has a problem: <reason>."`, with reasons such as `events is missing`, `event 3 has an unknown kind`, `event 3 has a retention out of range`.
- **Event checks:**
  - `kind`, `rating` and `mode` come from the known unions;
  - `rating` is present iff `kind === 'review'`;
  - `undoes` is present iff `kind === 'undo'`;
  - `retention` is in `[0.70, 0.99]`;
  - `cardId` parses;
  - `at` is a valid date, normalised to `toISOString()`;
  - `scheduled` is boolean, `answerMs` is a number, and `id` and `deviceId` are strings.
- **Other fields:** `settings` goes through `normalizeSettings`; `theme` must be `light | dark | system`.
- **`mergeBackupEvents`:**
  - Ids already present are skipped.
  - New events are added in one transaction, then the affected cards are rebuilt.
  - `cardsUpdated` = the number of distinct affected card IDs.
  - Everything is atomic: on any throw, nothing is written.

- [ ] **Step 1: Write the failing tests**

```ts
it('export holds every event, the settings and the theme', async () => {});
it('import into an empty db rebuilds cards equal to the source db', async () => {
  // source db: grades + mark-known + undo; export → parse → merge into fresh db → cards deep-equal
});
it('importing the same backup twice adds nothing the second time', async () => {
  expect((await mergeBackupEvents(ctx, b)).added).toBe(0);
});
it('merging two diverged histories keeps both sides and replays them', async () => {});
it.each([
  ['[]', "This file isn't a Spanish Flash Cards backup."],
  ['{"app":"x","format":1}', "This file isn't a Spanish Flash Cards backup."],
  ['{"app":"spanish-flash-cards","format":1,"settings":{},"theme":"system"}', 'This backup has a problem: events is missing.'],
  ['not json', "This file isn't a Spanish Flash Cards backup."],
])('parseBackup(%s) → error (Review Focus 4)', (text, msg) => expect(parseBackup(text)).toEqual({ ok: false, error: msg }));
it('rejects unknown kinds, a missing rating, out-of-range retention and bad card ids', () => {});
it('normalises a non-canonical at', () => { /* "2026-11-13T10:00:00+01:00" → "2026-11-13T09:00:00.000Z" */ });
it('a failure inside the merge writes nothing', async () => { /* pool.get throws → events count unchanged */ });
it('markExported / getLastExportAt round-trip; backupFileName uses the local date', async () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/db/backup.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/db/backup.ts`**

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/db && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/db/backup.ts src/db/backup.test.ts
git commit -m "feat(db): backup export, strict parse and merge-by-event-id import"
```

---

### Task 4: Live settings, theme setter, persistence and "save all audio"

**Files:**
- Modify: `src/app/AppDataProvider.tsx`, `src/app/appData.ts`, `src/design/theme.ts`, `src/design/theme.test.ts`, `src/audio/player.ts`, `src/audio/player.test.ts`, `src/test/appData.ts`
- Create: `src/app/persistence.ts`, `src/app/persistence.test.ts`, `src/audio/saveAll.ts`, `src/audio/saveAll.test.ts`, `src/app/AppDataProvider.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  // theme.ts
  export function setThemePreference(pref: ThemePreference, storage: Pick<Storage, 'setItem'> | null, root: HTMLElement, media: Pick<MediaQueryList, 'matches'>): void; // stores and applies at once
  // persistence.ts
  export async function ensurePersistentStorage(storage?: Pick<StorageManager, 'persisted' | 'persist'>): Promise<boolean>; // false when APIs are missing
  // player.ts (added)
  cachedCount(urls: readonly string[]): number;  // how many of urls are in the in-memory cached set
  // saveAll.ts
  export const AUDIO_TOTAL_MB = 39;
  export function allClipUrls(words: readonly Word[]): string[];   // word + example clips, de-duplicated
  export type SaveAllResult = { status: 'done' | 'cancelled' | 'failed'; saved: number; total: number };
  export function saveAllClips(player: AudioPlayer, urls: readonly string[], opts: { onProgress(saved: number, total: number): void; signal: AbortSignal }): Promise<SaveAllResult>;
  // AppDataProvider.tsx: useAppData() now returns AppState
  export interface AudioSaveState { status: 'idle' | 'running' | 'done' | 'cancelled' | 'failed'; saved: number; total: number }
  export interface AppState extends AppData {
    updateSettings(patch: Partial<Settings>): Promise<Settings>;
    storagePersisted: boolean | null;   // null until checked
    audioSave: AudioSaveState;
    startAudioSave(): void;
    cancelAudioSave(): void;
  }
  ```

**Rules:**
- `updateSettings`:
  - `saveSettings`, then `await ctx.pool.ensure([s.retention])`;
  - set state `{ settings: s, ctx: { ...ctx, retention: s.retention } }`;
  - return `s`.
- `ensurePersistentStorage` runs once after the data opens, and its result is stored in `storagePersisted`.
- `saveAllClips`:
  - three workers;
  - already-cached URLs count as saved without fetching;
  - an `ensureCached` false or throw stops the run as `failed`;
  - an abort gives `cancelled`.
- The audio-save run lives in the provider, so it survives route changes.

- [ ] **Step 1: Write the failing tests**

```ts
it('setThemePreference stores and applies immediately', () => {});
it('ensurePersistentStorage asks once and reports the result; missing APIs → false', async () => {});
it('saveAllClips counts up, skips cached clips, stops on failure, and cancels', async () => {});
it('updateSettings saves, updates useAppData().settings and ctx.retention', async () => {});
it('the audio-save run continues after the consumer unmounts (Review Focus 3)', async () => {
  // render a consumer that calls startAudioSave, unmount it, render another consumer → status 'running' then 'done'
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/app src/audio src/design`
Expected: FAIL.

- [ ] **Step 3: Implement it, and extend `testAppData` so tests can inject a player with `cachedCount`**

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npm run typecheck && npm run lint`
Expected: PASS, with no new lint warnings.

- [ ] **Step 5: Commit**

```bash
git add src/app src/audio src/design src/test
git commit -m "feat(app): live settings, theme setter, persistent storage and save-all-audio runner"
```

---

### Task 5: Tab bar, routes, install banner and sheet

**Files:**
- Create: `src/ui/TabBar.tsx`, `src/ui/TabBar.test.tsx`, `src/app/install.ts`, `src/app/install.test.ts`, `src/ui/InstallSheet.tsx`, `src/ui/InstallSheet.test.tsx`
- Modify: `src/app/App.tsx`, `src/features/today/TodayScreen.tsx`, `src/features/today/TodayScreen.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export function TabBar(): JSX.Element;                  // NavLinks: '/' Today (end), '/words' Words, '/settings' Settings
  export const TAB_BAR_SPACE: string;                     // padding class reserving the bar's height + safe area
  export function isStandalone(win?: Pick<Window, 'matchMedia'> & { navigator: { standalone?: boolean } }): boolean;
  export function isIosSafari(nav?: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): boolean;
  export const INSTALL_BANNER_KEY = 'sfc.installBannerHidden';
  export function InstallSheet(props: { open: boolean; onClose(): void }): JSX.Element | null;
  ```
- Routes: `/words`, `/words/:id` and `/settings` render a temporary `<Navigate to="/" replace />`, which Tasks 6–8 replace.

**Rules:**
- **Tab bar** (visual spec §3.2):
  - a fixed position, `rounded-nav`, `shadow-nav`, inset 16 px, bottom `calc(22px + env(safe-area-inset-bottom))`;
  - active link: `bg-primary-soft text-primary font-extrabold` and `aria-current="page"`;
  - icons as in the mockups.
- **Today:** gains the tab bar and `TAB_BAR_SPACE`. Review and placement don't.
- **Banner and sheet:**
  - the banner and the sheet copy are as spec §5.5 and mockup `G-Install`;
  - the banner shows when `isIosSafari() && !isStandalone() && localStorage[INSTALL_BANNER_KEY] !== '1'`;
  - its "×" (`aria-label="Hide install tip"`) sets the key.

- [ ] **Step 1: Write the failing tests**

```ts
it('TabBar marks the active route with aria-current', () => {});
it.each([/* iPhone Safari UA → true; iPhone CriOS → false; iPadOS desktop UA with maxTouchPoints 5 → true; Android → false */])('isIosSafari', () => {});
it('isStandalone via display-mode or navigator.standalone', () => {});
it('Today shows the install banner only in iOS Safari outside the app, and × hides it for good', () => {});
it('InstallSheet traps focus, closes on Got it, scrim and Escape, and returns focus', () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/ui src/app src/features/today`
Expected: FAIL.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npm run typecheck && npm run lint && npm run build && npx playwright test --project=iphone e2e/shell.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui src/app src/features/today
git commit -m "feat(app): tab bar, word/settings routes, iOS install banner and sheet"
```

---

### Task 6: Words screen

**Files:**
- Create: `src/features/words/WordsScreen.tsx`, `src/features/words/WordRow.tsx`, `src/features/words/WordsScreen.test.tsx`
- Modify: `src/app/App.tsx` (the `/words` route)

**Interfaces:**
- Consumes:
  - `filterWords`, `wordStatus`, `isLeech`, `NO_FILTER` (Task 1);
  - `loadCardMap` (Task 2);
  - `TabBar`, `TAB_BAR_SPACE` (Task 5);
  - `TOPIC_LABELS` (`src/features/review/labels.ts`);
  - `TOPICS` (`pipeline/taxonomy.ts`).
- Produces: `export default function WordsScreen(): JSX.Element`; `WordRow({ word, status, leech, href })`.

**Rules (spec §5.2, mockup `G-List2c`):**
- **Filter state** lives in the URL search params `q`, `status`, `level` and `topic`. Missing params mean `NO_FILTER`. Use `replace` while typing.
- **Header:** "N of 1,000 known" uses `wordStatus === 'known'` over all words, and the total is `words.length` formatted with `toLocaleString('en-GB')`.
- **Status chips:** single-select (All · New · Learning · Known · Leeches).
- **Level ▾:** a native `<select>` styled as a chip, with options All levels and A1–C2. Its label shows the level, e.g. "A2 ▾".
- **Topic chips:** All topics, then `TOPICS` in order with `TOPIC_LABELS`.
- **Rows** link to `/words/${id}?${current params}`.
- **Empty result:** "No words match." with a **Clear filters** button.
- **Load failure:** "Couldn't load your progress." with Retry.

- [ ] **Step 1: Write the failing tests**

```tsx
it('shows the known count, all words in frequency order, and status pills', async () => {});
it('search is accent-insensitive and updates the URL', async () => {});
it('status, level and topic filters combine; Leeches shows leech-tagged rows', async () => {});
it('empty result shows "No words match." and Clear filters resets', async () => {});
it('a row links to the detail with the current params, and filters come back from the URL', async () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/features/words`
Expected: FAIL.

- [ ] **Step 3: Implement it, and route `/words`**

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/words src/app/App.tsx
git commit -m "feat(words): searchable, filterable word list"
```

---

### Task 7: Word detail screen

**Files:**
- Create: `src/features/words/WordDetailScreen.tsx`, `src/features/words/WordDetailScreen.test.tsx`, `src/ui/ConfirmDialog.tsx`
- Modify: `src/app/App.tsx` (the `/words/:id` route)

**Interfaces:**
- Consumes:
  - `loadWordDetail` (Task 2); `markWordKnown`, `resetWord`, `setWordSuspended`, `undoEvents` (Task 2);
  - `wordStatus`, `isLeech`, `recentAnswers` (Task 1); `cardStatus`;
  - `posLabel`, `TOPIC_LABELS`; `clipUrl` and `player.play`;
  - `SAVE_ERROR` (`src/features/review/useDailySession.ts`).
- Produces: `export default function WordDetailScreen(): JSX.Element`; `ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onCancel })`.

**Rules (spec §5.3, mockup `G-WordDetail`):**
- All copy is verbatim from §5.3: the progress lines, the leech warning, the Reset dialog, the action notes, and "Unsuspend first".
- **Dates:** `toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })`. Use "today" or "tomorrow" relative to the 04:00 study day (`studyDayStart`).
- **Suspended words:** Reset and Mark known are disabled, with "Unsuspend first".
- **Undo** calls `undoEvents(ctx, lastIds)` and shows for 6 s (a real timer, cleared on unmount).
- **Serialisation:** actions use a synchronous ref guard.
- **`formOf.lemmaIds`** that exist in `words` render as links to their detail pages.

- [ ] **Step 1: Write the failing tests**

```tsx
it('shows every field, both speakers, and per-direction progress lines', async () => {});
it('recent answers list, or "No answers yet."', async () => {});
it('Mark known → note with Undo; Undo restores the previous state', async () => {});
it('Reset asks first; Cancel writes nothing', async () => {});
it('a suspended word offers only Unsuspend', async () => {});
it('a leech shows the warning and Suspend', async () => {});
it('double tap writes one action', async () => {});
it('an unknown id shows "This word isn\'t in the word list." (Review Focus 2)', async () => {});
it('Back returns to /words with the same search params', async () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/features/words/WordDetailScreen.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement it, and route `/words/:id`**

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/words src/ui/ConfirmDialog.tsx src/app/App.tsx
git commit -m "feat(words): word detail with progress, history, and undoable word actions"
```

---

### Task 8: Settings screen

**Files:**
- Create: `src/features/settings/SettingsScreen.tsx`, `src/features/settings/SettingsScreen.test.tsx`, `src/features/settings/shareFile.ts`, `src/features/settings/shareFile.test.ts`
- Modify: `src/app/App.tsx` (the `/settings` route)

**Interfaces:**
- Consumes:
  - `useAppData()`, which returns `AppState` (Task 4): `updateSettings`, `storagePersisted`, `audioSave`, `startAudioSave`, `cancelAudioSave`;
  - `setThemePreference` and `readThemePreference` (`theme.ts`);
  - from Task 3: `exportProgress`, `backupFileName`, `parseBackup`, `mergeBackupEvents`, `markExported`, `getLastExportAt`;
  - `allClipUrls`, `AUDIO_TOTAL_MB` (Task 4); `player.cachedCount`;
  - `InstallSheet`, `TabBar` (Task 5).
- Produces:
  ```ts
  export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';
  export async function shareOrDownload(file: File, nav?: Pick<Navigator, 'share' | 'canShare'>, doc?: Document): Promise<ShareOutcome>;
  ```

**Rules (spec §5.4, §7, mockup `G-Settings`):**
- **`shareOrDownload`:**
  - uses `navigator.share({ files })` when `canShare({ files })` is true;
  - an `AbortError` from the share means `cancelled`;
  - otherwise it falls back to a Blob URL `<a download>`, clicked, then the URL is revoked.
  - `markExported` runs only on `shared` or `downloaded`.
- **Controls:**
  - new words per day: a stepper, 0–50;
  - max reviews: a select with Unlimited (`null`), 50, 100, 150, 200, 300, 500;
  - retention: a range 80–95, step 1, stored as `/100`;
  - autoplay: a switch;
  - theme: segmented.
  - Each change awaits `updateSettings`. On failure, show "Couldn't save the setting." and revert the shown value.
- **Import:**
  - a hidden file input `accept="application/json,.json"`, then `parseBackup`, then `mergeBackupEvents`, then `updateSettings(backup.settings)`, then `setThemePreference(backup.theme)`;
  - report text per §7;
  - errors shown inline.
- **Audio line:** "Audio saved for offline: {n} of {total} clips". The total comes from `allClipUrls(words).length`. The button and progress copy are verbatim from §5.4.

- [ ] **Step 1: Write the failing tests**

```ts
it('shareOrDownload prefers share, falls back to download, and maps AbortError to cancelled', async () => {});
```
```tsx
it('each study control saves and updates the provider; a failed save reverts', async () => {});
it('changing new words per day changes Today’s new-word count', async () => {});
it('theme segmented control applies at once', async () => {});
it('export records Last export; a cancelled share records nothing', async () => {});
it('import reports counts, restores settings, and shows parse errors', async () => {});
it('storage line reflects storagePersisted', async () => {});
it('save all audio shows progress, Cancel, done and failure copy', async () => {});
it('Add to Home Screen opens the install sheet', async () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/features/settings`
Expected: FAIL.

- [ ] **Step 3: Implement it, and route `/settings`**

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/settings src/app/App.tsx
git commit -m "feat(settings): study, theme, export/import, storage, save-all-audio, install"
```

---

### Task 9: Offline example audio (spec §8)

**Files:**
- Create: `src/features/review/prefetch.ts`, `src/features/review/prefetch.test.ts`
- Modify: `src/features/review/ReviewScreen.tsx`, `src/features/placement/PlacementScreen.tsx`, the matching tests

**Interfaces:**
- Produces: `export function sessionClipUrls(queue: readonly QueueItem[], newLimit?: number): string[]`. It returns the word and example clips of every non-new item plus the first `newLimit` (default 50) new items, de-duplicated, in queue order.

**Rules:**
- **Review:** prefetch `sessionClipUrls(queue)` after the first load **and after each visibility reload**. That replaces the "first 50 items, once" behaviour.
- **Placement:** prefetch the word **and** example clips of the batch.
- **Diagnosis:** the cause of the iPhone symptom is confirmed on the device with the Settings "Audio saved for offline" line (Task 8). The implementer records in the report that the device check is pending for the user. No code beyond this task is guessed.

- [ ] **Step 1: Write the failing tests**

```ts
it('sessionClipUrls covers every due card plus the first 50 new, word and example', () => {});
```
```tsx
it('review prefetches session clips on load and again after a visibility reload', async () => {});
it('placement prefetches example clips too', async () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/features/review/prefetch.test.ts src/features/review/ReviewScreen.test.tsx src/features/placement`
Expected: FAIL.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/review src/features/placement
git commit -m "fix(audio): prefetch every due card's and the next 50 new cards' word and example clips"
```

---

### Task 10: E2E and docs

**Files:**
- Create: `e2e/words.spec.ts`, `e2e/settings.spec.ts`
- Modify: `e2e/shell.spec.ts` (if the tab bar changes its assertions), `PLAN.md`, `docs/superpowers/specs/2026-11-11-visual-design-design.md`, `CLAUDE.md`

- [ ] **Step 1: Write the e2e specs (`iphone` project; selectors by role and label)**

```ts
test('tabs move between Today, Words and Settings', async ({ page }) => {});
test('search "cancion" opens canción; Back restores the search', async ({ page }) => {});
test('mark known on the detail page, then Undo', async ({ page }) => {});
test('setting new words per day to 5 shows 5 new words on Today', async ({ page }) => {});
test('export then import the same file → "Nothing new to import."', async ({ page }) => {
  // download fallback (WebKit Playwright has no file share): page.waitForEvent('download') → save → setInputFiles
});
test('no horizontal scroll at 320 px on Words, a word detail and Settings; the tab bar never covers the last row', async ({ page }) => {});
```

- [ ] **Step 2: Run e2e**

Run: `npm run build && npx playwright test --project=iphone`, then `--project=chromium-offline`, then `--project=chromium-touch`.
Expected: all pass. The first navigation may reset once.

- [ ] **Step 3: Update the docs**

- **`PLAN.md`:**
  - §7 Phase 2: mark 2c done;
  - mark "For 2c: rebuild the ActionContext" done;
  - update the example-audio known bug with what Task 9 changed and that the on-device check is pending;
  - add the 2c manual checks: share-sheet export to Files, import from Files, the banner in Safari only, the storage line, save all audio, offline sentence audio, list scrolling.
- **Visual spec:**
  - §3.2: the second chip row, the Leech tag and Level ▾;
  - §3.4: the newly designed screens (`G-List2c`, `G-WordDetail`, `G-Settings`, `G-Install`).
- **`CLAUDE.md`:**
  - `db.cards` is written only by `appendEvents` and `rebuildCards` (both via replay);
  - list `src/features/words/`, `src/features/settings/`, `src/db/backup.ts` and `src/audio/saveAll.ts`.

- [ ] **Step 4: Verify everything and commit**

Run: `npm test && npm run typecheck && npm run lint && npm run format:check && npm run build`
Expected: all pass.

```bash
git add e2e PLAN.md CLAUDE.md docs/superpowers/specs/2026-11-11-visual-design-design.md
git commit -m "test(e2e): words, settings and backup round-trip; docs for 2c"
```

- [ ] **Step 5: Ask before merging** (a push to `main` deploys).
