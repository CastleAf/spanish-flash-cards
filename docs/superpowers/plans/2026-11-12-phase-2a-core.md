# Phase 2a: Study Core (domain + storage) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fully tested, UI-free study core: IndexedDB storage with an append-only event log, FSRS scheduling rebuilt by replay, undo, word-level manual actions, settings, and the daily-session builder. The Phase 2b card UI and the 2c word list/settings screens call it directly.

**Architecture:**
- `src/domain/` holds pure, synchronous logic that takes `now` as a parameter: ids, the study day, settings normalisation, replay (event log → `CardState`), card status and the daily session.
- `src/db/` is the only code that touches Dexie. Every write goes through one transaction that appends events and re-replays each affected card from its full event list, so the cached `CardState` always equals a replay.
- ts-fsrs v6's `DefaultScheduler()` is async, and Dexie transactions must not await foreign promises. Schedulers are therefore preloaded per retention in a `SchedulerPool` before each transaction opens.

**Tech Stack:** TypeScript 7, `ts-fsrs` **6.0.0** (FSRS-7 via `DefaultScheduler`), `dexie` 4.4, `fake-indexeddb` 6 (tests only), Vitest 5, Playwright (one assertion).

**Spec:** `PLAN.md`: §1 "Defaults picked during planning", §2.1 (F3–F7), §5.2 data model, §7 Phase 2 incl. "Carried over into Phase 2". There is no separate design doc. The decisions this plan adds are listed below under **Decisions** and are written back into `PLAN.md` in Task 7.

**Branch:** `phase-2a-core` (create it from `main`).

## Decisions (made in this plan; Task 7 records them in PLAN.md)

1. **Phase 2 is split** into 2a (this plan), 2b (review screen, audio player, Today screen, placement sort UI, delete `audio-check.html`) and 2c (word list + detail, settings, export/import, iOS install sheet, `storage.persist()`). **In the MVP:** F7 leech flag and the placement sort. **Moved out:** the F30 backup reminder goes to Phase 4, and "Report a problem" (§6.2) goes to Phase 5.
2. **FSRS:** `await DefaultScheduler({ desiredRetention, enableFuzz: true })` from `ts-fsrs@6.0.0`, which uses the FSRS-7 model with learning steps `1m, 10m` and relearning steps `10m`. Fuzz is seeded by `cardId + reps`, so replay is deterministic. The version is pinned exactly, because a different version can change replayed due dates. Cards hold real `Date` objects (`dueAt`, `lastReviewAt`), and ts-fsrs throws "Expected valid Date fields" on strings.
3. **Lazy card rows:** a `CardState` row exists only once a card has at least one live event. A word with no row is new.
4. **Replay derives two extra fields:**
   - `introducedAt`: the `at` of the first live scheduled review;
   - `passedAt`: the first live good/easy review or mark-known.

   `passedAt` on the ES→EN card unlocks the EN→ES card. `introducedAt` counts new cards per day.
5. **Mark known (F6, F15, placement)** is **word-level**: one `mark-known` event per direction, both with the same `at`. Replay applies an Easy review and then pushes `dueAt` to `at + 180 days` (`scheduledDays = 180`), leaving FSRS's memory state untouched. `markedKnown` is cleared by a later `again`. Mark-known does **not** use up the new-card budget.
6. **Reset, suspend and unsuspend** are word-level too, with one event per direction.
7. **Undo** undoes the latest live *action*: every live non-undo event that shares the newest `at`. All events of one action carry the same `at` (`now.toISOString()`).
8. **Daily queue order:**
   1. due reviews, most overdue first: Review-state cards due before the next 04:00, plus (re)learning cards due ≤ now;
   2. new cards in `freqRank` order, ES→EN before EN→ES at equal rank, capped at `newPerDay − introducedToday`;
   3. (re)learning cards due later today, soonest first, so "it comes back later today" holds and the session can finish in one sitting.

   Then siblings are buried: a card is dropped if its sibling has a live review today or appears earlier in the queue. Suspended cards and cards whose word isn't in the data (retired) are skipped. `maxReviews` (null = unlimited) caps part 1 minus the reviews already done today.
9. **`mode`** gains `'placement'` (placement sort) and `'manual'` (word-list actions). `scheduled` is true for every Phase 2 event. Replay ignores `review` events with `scheduled: false` (Phase 3 free practice).
10. **Settings** live in Dexie (`meta` row `settings`): `newPerDay` 10 (0–50), `maxReviews` null (or 0–9999), `retention` 0.90 (0.80–0.95, two decimals), `autoplay` true. The theme stays in localStorage `sfc.theme` (pre-paint). `accentMode` waits for Phase 3.
11. **App `Word` type** is a type-only re-export of the pipeline's `z.infer` type, so the two can't drift and zod stays out of the bundle.

## Global Constraints

- **No clock reads in `src/domain/` or `src/db/`:** every function takes `now: Date`. No `Date.now()`, no `new Date()` without arguments. `crypto.randomUUID()` is allowed for event IDs and the device ID.
- **Event log is the source of truth:** `db.cards` is written only by `appendEvents` (Task 5), inside the same transaction that adds the events.
- **Study day:** starts at **04:00 local time**. Use local `Date` setters (`setHours(4, 0, 0, 0)`, `setDate(+1)`) so DST is handled.
- **Rating map:** `again` → `Rating.Again` (1), `good` → `Rating.Good` (3), `easy` → `Rating.Easy` (4). `Hard` is never used.
- **Constants** (exported from `src/domain/constants.ts`): `DAY_ROLLOVER_HOUR = 4`, `MARK_KNOWN_DAYS = 180`, `KNOWN_INTERVAL_DAYS = 21`, `LEECH_LAPSES = 8`.
- **Card ID:** `${wordId}:${direction}`, where direction is `'es-en' | 'en-es'`. Word IDs never contain `:`.
- **IndexedDB:** database name `sfc`, schema version 1.
- **Tests:** files under `src/domain/` and `src/db/` start with `// @vitest-environment node`. DB tests `import 'fake-indexeddb/auto'` and open a uniquely named DB per test.
- **Phase gate:** no React components, routes, audio player or UI in 2a.
- **Git:** work on `phase-2a-core`. A push to `main` deploys, so ask before merging or pushing.

## Review Focus

1. **Dates surviving IndexedDB:** a card is graded, read back from Dexie, and graded again. ts-fsrs rejects non-`Date` fields, so this must work after a real round-trip → test in Task 5.
2. **A crash between the event write and the card write:** the event and the card update commit together or not at all. Force a replay failure inside the transaction and expect no new event row → test in Task 5.
3. **Studying across midnight:** at 00:30, reviews made at 22:00 the previous evening belong to the same study day (for the new-card budget, sibling burying and `doneToday`). At 04:00 the day rolls over → tests in Tasks 1 and 4.
4. **A word retired from the data while its progress exists:** the session skips it without crashing → test in Task 4.
5. **Undoing a word-level action:** undo after "I already know this" restores *both* directions, two undos in a row walk back two actions, and undo with nothing left returns `[]` → tests in Task 5.

---

### Task 1: Dependencies, types, ids, study day, prerequisite fixes

**Files:**
- Modify: `package.json` (deps), `vite.config.ts` (audio `cacheableResponse`), `.gitignore`, `e2e/audio-offline.spec.ts:36-39`
- Create: `src/domain/types.ts`, `src/domain/constants.ts`, `src/domain/ids.ts`, `src/domain/studyDay.ts`, `src/domain/studyDay.test.ts`, `src/domain/ids.test.ts`

**Interfaces:**
- Produces (`src/domain/types.ts`):
  ```ts
  export type { Word } from '../../pipeline/schema.ts';
  import type { DefaultSchedulerCard } from 'ts-fsrs';
  export type FsrsCard = DefaultSchedulerCard;
  export type Direction = 'es-en' | 'en-es';
  export type Rating = 'again' | 'good' | 'easy';
  export type EventKind = 'review' | 'mark-known' | 'reset' | 'suspend' | 'unsuspend' | 'undo';
  export type StudyMode = 'daily' | 'endless' | 'topic' | 'typed' | 'mc' | 'listening' | 'placement' | 'manual';
  export interface CardState {
    id: string; wordId: string; direction: Direction; fsrs: FsrsCard;
    suspended: boolean; markedKnown: boolean; leech: boolean;
    introducedAt?: string; passedAt?: string; // ISO
  }
  export interface ReviewLog {
    id: string; cardId: string; kind: EventKind; rating?: Rating; undoes?: string;
    mode: StudyMode; scheduled: boolean; retention: number; answerMs: number;
    at: string; deviceId: string;
  }
  ```
- Produces (`src/domain/ids.ts`): `cardIdOf(wordId: string, direction: Direction): string`, `parseCardId(cardId: string): { wordId: string; direction: Direction }`, `siblingOf(cardId: string): string`, `DIRECTIONS: readonly Direction[]` (`['es-en', 'en-es']`).
- Produces (`src/domain/studyDay.ts`): `studyDayStart(now: Date): Date`, `studyDayEnd(now: Date): Date` (= the next day's start).

- [ ] **Step 1: Branch and install**

```bash
git checkout -b phase-2a-core
npm install --save-exact ts-fsrs@6.0.0
npm install dexie@^4.4.7
npm install -D fake-indexeddb@^6.2.8
```

- [ ] **Step 2: Write the failing tests**

`src/domain/studyDay.test.ts` (local-time constructors, so it passes in any time zone):
```ts
it('a day starts at 04:00 local', () => {
  expect(studyDayStart(new Date(2026, 10, 12, 10, 0))).toEqual(new Date(2026, 10, 12, 4, 0));
  expect(studyDayEnd(new Date(2026, 10, 12, 10, 0))).toEqual(new Date(2026, 10, 13, 4, 0));
});
it('00:30 still belongs to the previous study day', () => {
  expect(studyDayStart(new Date(2026, 10, 13, 0, 30))).toEqual(new Date(2026, 10, 12, 4, 0));
});
it('03:59 is yesterday, 04:00 is today', () => {
  expect(studyDayStart(new Date(2026, 10, 13, 3, 59))).toEqual(new Date(2026, 10, 12, 4, 0));
  expect(studyDayStart(new Date(2026, 10, 13, 4, 0))).toEqual(new Date(2026, 10, 13, 4, 0));
});
```
`src/domain/ids.test.ts`:
```ts
expect(cardIdOf('perro-n', 'es-en')).toBe('perro-n:es-en');
expect(parseCardId('banco-n-2:en-es')).toEqual({ wordId: 'banco-n-2', direction: 'en-es' });
expect(siblingOf('perro-n:es-en')).toBe('perro-n:en-es');
expect(() => parseCardId('perro-n')).toThrow();
```

- [ ] **Step 3: Run them to verify they fail**

Run: `npx vitest run src/domain`
Expected: FAIL (modules not found).

- [ ] **Step 4: Implement `types.ts`, `constants.ts`, `ids.ts`, `studyDay.ts`**

`types.ts` re-exports the pipeline `Word` with `export type`, so zod is erased from the bundle. If `tsc -b` rejects the cross-project import, fall back to `src/domain/word.ts` with a hand-copied interface plus `src/domain/word.test.ts` holding `expectTypeOf<PipelineWord>().toEqualTypeOf<Word>()`. Record which option was used in the commit message.

- [ ] **Step 5: Prerequisite fixes from PLAN.md "Carried over into Phase 2"**
  - `vite.config.ts`: the audio route's `cacheableResponse` becomes `{ statuses: [200], headers: { 'content-type': 'audio/mpeg' } }`.
  - `e2e/audio-offline.spec.ts`: inside the existing `if (!process.env.E2E_BASE_URL)` block, add `expect(sw).toMatch(/"content-type":\s*"audio\/mpeg"/);`.
  - `.gitignore`: under `# Pipeline downloads`, add `public/audio/*.tmp`.

- [ ] **Step 6: Verify**

Run: `npx vitest run src/domain && npm run typecheck && npm run lint && npm run build && npx playwright test e2e/audio-offline.spec.ts`
Expected: all pass. The audio e2e now also proves that `dist/sw.js` contains the header check.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json vite.config.ts .gitignore e2e/audio-offline.spec.ts src/domain
git commit -m "feat(domain): types, card ids, 04:00 study day; only cache audio/mpeg as audio"
```

---

### Task 2: Settings normalisation and the scheduler pool

**Files:**
- Create: `src/domain/settings.ts`, `src/domain/settings.test.ts`, `src/domain/scheduler.ts`, `src/domain/scheduler.test.ts`

**Interfaces:**
- Consumes: `Rating` from Task 1.
- Produces (`settings.ts`):
  ```ts
  export interface Settings { newPerDay: number; maxReviews: number | null; retention: number; autoplay: boolean }
  export const DEFAULT_SETTINGS: Settings; // { newPerDay: 10, maxReviews: null, retention: 0.9, autoplay: true }
  export function normalizeSettings(input: unknown): Settings;
  ```
- Produces (`scheduler.ts`):
  ```ts
  import { DefaultScheduler } from 'ts-fsrs';
  export type Scheduler = DefaultScheduler;
  export interface SchedulerPool { ensure(retentions: Iterable<number>): Promise<void>; get(retention: number): Scheduler }
  export function createSchedulerPool(): SchedulerPool;
  export function toGrade(rating: Rating): 1 | 3 | 4;
  ```

- [ ] **Step 1: Write the failing tests**

```ts
// settings.test.ts
it('fills defaults', () => expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS));
it('clamps and rounds', () => {
  expect(normalizeSettings({ newPerDay: 80, maxReviews: -5, retention: 0.999, autoplay: false }))
    .toEqual({ newPerDay: 50, maxReviews: 0, retention: 0.95, autoplay: false });
  expect(normalizeSettings({ newPerDay: 7.6, retention: 0.8234 })).toMatchObject({ newPerDay: 8, retention: 0.82 });
});
it('keeps null maxReviews (unlimited) and drops wrong types field by field', () => {
  expect(normalizeSettings({ maxReviews: null, newPerDay: 'x', autoplay: 'yes' }))
    .toEqual({ ...DEFAULT_SETTINGS, maxReviews: null });
});
// scheduler.test.ts
it('get() throws for a retention that was not ensured', () => {
  expect(() => createSchedulerPool().get(0.9)).toThrow(/0\.9/);
});
it('different retentions give different intervals', async () => {
  const pool = createSchedulerPool();
  await pool.ensure([0.8, 0.95]);
  const at = new Date('2026-11-12T09:00:00Z');
  const due = (r: number) => {
    const s = pool.get(r);
    return s.review({ card: s.newCard({ now: at, cardId: 'x:es-en' }), grade: toGrade('good'), now: at }).card.dueAt.getTime();
  };
  expect(due(0.8)).toBeGreaterThan(due(0.95));
});
it('maps ratings', () => expect(['again', 'good', 'easy'].map((r) => toGrade(r as Rating))).toEqual([1, 3, 4]));
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/domain/settings.test.ts src/domain/scheduler.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement**

`createSchedulerPool` keeps a `Map<number, Scheduler>`. `ensure` awaits `DefaultScheduler({ desiredRetention: r, enableFuzz: true })` for each missing retention. `get` throws `Error(\`Scheduler for retention ${r} not loaded\`)`.

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/domain`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain
git commit -m "feat(domain): settings normalisation and per-retention FSRS-7 scheduler pool"
```

---

### Task 3: Replay and card status

**Files:**
- Create: `src/domain/replay.ts`, `src/domain/replay.test.ts`, `src/domain/status.ts`, `src/domain/status.test.ts`, `src/test/fixtures.ts`

**Interfaces:**
- Consumes: `SchedulerPool`, `toGrade` (Task 2); `CardState`, `ReviewLog`, `parseCardId` (Task 1).
- Produces (`replay.ts`):
  ```ts
  export function liveEvents(events: readonly ReviewLog[]): ReviewLog[]; // drops undo events and the events they undo; sorted by (at, id)
  export function replayCard(cardId: string, events: readonly ReviewLog[], pool: SchedulerPool): CardState | undefined;
  ```
- Produces (`status.ts`): `export type CardStatus = 'new' | 'learning' | 'known' | 'suspended'; export function cardStatus(card: CardState | undefined): CardStatus;`
- Produces (`src/test/fixtures.ts`, test-only):
  - `makeWord(lemma: string, freqRank: number, overrides?: Partial<Word>): Word` (id `${lemma}-n`);
  - `makeEvent(cardId: string, kind: EventKind, at: string, overrides?: Partial<ReviewLog>): ReviewLog` (defaults: `mode: 'daily'`, `scheduled: true`, `retention: 0.9`, `answerMs: 0`, `deviceId: 'test'`, `id: \`${cardId}@${at}\``);
  - `makeCard(opts: { wordId: string; direction?: Direction; state: 0 | 1 | 2 | 3; dueAt: Date; scheduledDays?: number; suspended?: boolean; markedKnown?: boolean; introducedAt?: string; passedAt?: string }): CardState`, which builds a full FSRS card shape (`stability`, `stabilityFast`, `difficulty`, `state`, `scheduleStatus`, `dueAt`, `lastReviewAt`, `cardId`, `reps`, `lapses`, `scheduledDays`, `learningStep`).

**Replay rules** (each live event, in `(at, id)` order). The card starts as `pool.get(first.retention).newCard({ now: first.at, cardId })` with every flag false:

| Event | Effect |
|---|---|
| `review` with `scheduled` | `fsrs = pool.get(e.retention).review({ card: fsrs, grade: toGrade(e.rating), now }).card`; `introducedAt ??= at`; `passedAt ??= at` if good/easy; `markedKnown = false` if again |
| `review`, unscheduled | no change |
| `mark-known` | Easy review as above, then `dueAt = at + MARK_KNOWN_DAYS` (ms arithmetic), `scheduledDays = MARK_KNOWN_DAYS`; `markedKnown = true`; `passedAt ??= at` |
| `reset` | `fsrs = newCard({ now: at, cardId })`; `markedKnown = false`; `introducedAt` and `passedAt` cleared |
| `suspend` / `unsuspend` | `suspended = true / false` |

After all events: `leech = fsrs.lapses >= LEECH_LAPSES`. No live events → `undefined`.

**Status** (first match wins): `suspended` → `'suspended'`; no card or `state === New` → `'new'`; `markedKnown` → `'known'`; `state === Review && scheduledDays >= KNOWN_INTERVAL_DAYS` → `'known'`; otherwise `'learning'`.

- [ ] **Step 1: Write the failing tests** (`replay.test.ts`, with a pool ensured for `[0.8, 0.9, 0.95]` in `beforeAll`; `C = 'perro-n:es-en'`; `T0`, `T1`, `T2` = ISO strings one hour apart from `'2026-11-12T09:00:00.000Z'`)

```ts
it('no live events → undefined', () => expect(replayCard(C, [], pool)).toBeUndefined());
it('good on a new card → Review state, introduced and passed', () => {
  const s = replayCard(C, [makeEvent(C, 'review', T0, { rating: 'good' })], pool)!;
  expect(s.fsrs.state).toBe(2);
  expect(s.introducedAt).toBe(T0);
  expect(s.passedAt).toBe(T0);
  expect(s.fsrs.dueAt).toBeInstanceOf(Date);
});
it('again on a new card → introduced, not passed, due in 1 minute', () => {
  const s = replayCard(C, [makeEvent(C, 'review', T0, { rating: 'again' })], pool)!;
  expect(s.passedAt).toBeUndefined();
  expect(s.fsrs.dueAt.getTime() - Date.parse(T0)).toBe(60_000);
});
it('an undone event is skipped; undoing everything → undefined', () => {
  const g = makeEvent(C, 'review', T0, { rating: 'good' });
  const e = makeEvent(C, 'review', T1, { rating: 'easy' });
  const u = makeEvent(C, 'undo', T2, { undoes: e.id });
  expect(replayCard(C, [g, e, u], pool)).toEqual(replayCard(C, [g], pool));
  expect(replayCard(C, [g, makeEvent(C, 'undo', T2, { undoes: g.id })], pool)).toBeUndefined();
});
it('mark-known pushes 180 days and is known; a later again clears it', () => {
  const k = replayCard(C, [makeEvent(C, 'mark-known', T0)], pool)!;
  expect(k.fsrs.dueAt.getTime() - Date.parse(T0)).toBe(180 * 86_400_000);
  expect(k.markedKnown).toBe(true);
  expect(cardStatus(k)).toBe('known');
  expect(k.introducedAt).toBeUndefined();
  const due = k.fsrs.dueAt.toISOString();
  const f = replayCard(C, [makeEvent(C, 'mark-known', T0), makeEvent(C, 'review', due, { rating: 'again' })], pool)!;
  expect(f.markedKnown).toBe(false);
});
it('reset → New with progress fields cleared', () => {
  const s = replayCard(C, [makeEvent(C, 'review', T0, { rating: 'good' }), makeEvent(C, 'reset', T1)], pool)!;
  expect(s.fsrs.state).toBe(0);
  expect([s.introducedAt, s.passedAt, s.markedKnown]).toEqual([undefined, undefined, false]);
});
it('suspend / unsuspend toggle the flag', () => { /* suspend → true; suspend + unsuspend → false */ });
it('unscheduled reviews do not move FSRS', () => {
  const g = makeEvent(C, 'review', T0, { rating: 'good' });
  const free = makeEvent(C, 'review', T1, { rating: 'again', scheduled: false });
  expect(replayCard(C, [g, free], pool)!.fsrs).toEqual(replayCard(C, [g], pool)!.fsrs);
});
it('each event uses its own retention', () => {
  const at = (r: number) => replayCard(C, [makeEvent(C, 'review', T0, { rating: 'good', retention: r })], pool)!.fsrs.dueAt.getTime();
  expect(at(0.8)).toBeGreaterThan(at(0.95));
});
it('8 lapses → leech', () => {
  // good at T0, then 8 × (again at due, good at due) → lapses === 8, leech === true; after 7 cycles leech === false
});
it('is deterministic and order-independent of the input array', () => {
  const evs = [/* 4 mixed events */];
  expect(replayCard(C, evs, pool)).toEqual(replayCard(C, [...evs].reverse(), pool));
});
```
`status.test.ts`: `undefined` → `'new'`; New with `suspended` → `'suspended'`; Review with `scheduledDays` 20 → `'learning'`, 21 → `'known'`; Relearning → `'learning'`; Learning with `markedKnown` → `'known'`.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/domain/replay.test.ts src/domain/status.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `liveEvents`, `replayCard` and `cardStatus` per the rules above**

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/domain`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain src/test/fixtures.ts
git commit -m "feat(domain): rebuild card state by replaying the event log; card status"
```

---

### Task 4: Daily session builder

**Files:**
- Create: `src/domain/session.ts`, `src/domain/session.test.ts`

**Interfaces:**
- Consumes: `liveEvents` (Task 3), `studyDayStart/End` and ids (Task 1), `Settings` (Task 2).
- Produces:
  ```ts
  export interface QueueItem { cardId: string; word: Word; direction: Direction; isNew: boolean }
  export interface DailySession { queue: QueueItem[]; doneToday: number; newToday: number }
  export function buildDailySession(input: {
    words: readonly Word[]; cards: readonly CardState[]; todayEvents: readonly ReviewLog[];
    settings: Settings; now: Date;
  }): DailySession;
  ```

**Algorithm** (Decision 8, step by step):
1. `start = studyDayStart(now)` and `end = studyDayEnd(now)`. `reviewedToday` = the set of card IDs with a live `review` event at or after `start`. `doneToday = reviewedToday.size`. `newToday` = the number of cards with `introducedAt >= start.toISOString()`.
2. Skip any card that is `suspended` or whose `wordId` isn't in `words`.
3. **Due**: non-New cards with (`state === Review` and `dueAt < end`) or (`state` Learning/Relearning and `dueAt <= now`), sorted by `dueAt` ascending, then `cardId`. If `maxReviews !== null`, keep the first `max(0, maxReviews − |reviewedToday cards whose introducedAt < start|)`.
4. **New candidates**: for each word in `freqRank` order, its ES→EN card if it has no row or `state === New`; then its EN→ES card under the same condition, but only when the ES→EN card has a `passedAt`.
5. **Later**: Learning/Relearning cards with `now < dueAt < end`, soonest first.
6. Walk due → new → later and drop an item when its sibling is in `reviewedToday` or was already kept. New items also stop once `newPerDay − newToday` of them are kept. Apply the budget after burying, so buried cards don't use it up.

- [ ] **Step 1: Write the failing tests** (`NOW = new Date(2026, 10, 12, 10, 0)`, `S = DEFAULT_SETTINGS`, and `words` = `makeWord` × 30 with ranks 1–30)

```ts
it('empty progress → the first 10 ES→EN cards by frequency', () => {
  const s = buildDailySession({ words, cards: [], todayEvents: [], settings: S, now: NOW });
  expect(s.queue.map((q) => q.cardId)).toEqual(words.slice(0, 10).map((w) => `${w.id}:es-en`));
  expect(s.queue.every((q) => q.isNew)).toBe(true);
});
it('due reviews come first, most overdue first', () => {
  // two Review cards (ranks 20, 21) due yesterday 09:00 and two days ago → those two first, older first, then 10 new
});
it('a Review card due later today (before 04:00 tomorrow) is due; after 04:00 it is not', () => {});
it('a learning card due in 30 min goes after the new cards; one due now goes with reviews', () => {});
it('new budget = newPerDay − cards introduced today; mark-known does not count', () => {
  // three cards with introducedAt today → 7 new; a markedKnown card with no introducedAt → still 10 − 3
});
it('EN→ES appears only after ES→EN has passed, and not on the same day', () => {
  // es-en passedAt yesterday (Review, due in 5 days) → en-es is new and appears in freqRank order (before rank-2 es-en)
  // es-en passedAt today + live review today → en-es absent
});
it('buries siblings: both due → only the first; sibling reviewed today → absent', () => {});
it('skips suspended cards and cards whose word is not in the data', () => {
  const ghost = makeCard({ wordId: 'retirado-n', state: 2, dueAt: new Date(2026, 10, 11) });
  expect(buildDailySession({ words, cards: [ghost], todayEvents: [], settings: S, now: NOW }).queue
    .some((q) => q.word.id === 'retirado-n')).toBe(false);
});
it('maxReviews caps due reviews, counting reviews already done today', () => {
  // maxReviews 3, 2 non-new cards reviewed today, 5 due → 1 due review in the queue
});
it('at 00:30 the evening before still counts as today', () => {
  const late = new Date(2026, 10, 13, 0, 30);
  // event at 2026-11-12 22:00 local on card A → doneToday 1 and A's sibling buried; at 04:00 on the 13th → doneToday 0
});
it('undone reviews do not count', () => {});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/domain/session.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `buildDailySession` per the algorithm**

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/domain`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain
git commit -m "feat(domain): daily session (due, new by frequency, later learning; burying, EN→ES unlock)"
```

---

### Task 5: Dexie database, event append, actions and undo

**Files:**
- Create: `src/db/db.ts`, `src/db/actions.ts`, `src/db/db.test.ts`, `src/db/actions.test.ts`

**Interfaces:**
- Consumes: `replayCard` (Task 3), `SchedulerPool` (Task 2), `normalizeSettings`/`Settings` (Task 2), ids (Task 1).
- Produces (`db.ts`):
  ```ts
  export interface MetaRow { key: string; value: unknown }
  export type AppDb = Dexie & { cards: EntityTable<CardState, 'id'>; events: EntityTable<ReviewLog, 'id'>; meta: EntityTable<MetaRow, 'key'> };
  export function createDb(name?: string): AppDb; // default 'sfc'; version(1).stores({ cards: 'id, wordId', events: 'id, cardId, at', meta: 'key' })
  export function getDeviceId(db: AppDb): Promise<string>; // creates a randomUUID once under meta 'deviceId'
  export function getSettings(db: AppDb): Promise<Settings>; // normalizeSettings(meta 'settings')
  export function saveSettings(db: AppDb, patch: Partial<Settings>): Promise<Settings>;
  ```
- Produces (`actions.ts`):
  ```ts
  export interface ActionContext { db: AppDb; pool: SchedulerPool; deviceId: string; retention: number }
  export type NewEvent = Pick<ReviewLog, 'cardId' | 'kind' | 'mode'> & Partial<Pick<ReviewLog, 'rating' | 'undoes' | 'answerMs'>>;
  export function appendEvents(ctx: ActionContext, events: NewEvent[], now: Date): Promise<void>;
  export function gradeCard(ctx: ActionContext, input: { wordId: string; direction: Direction; rating: Rating; mode: StudyMode; answerMs: number }, now: Date): Promise<CardState>;
  export function markWordKnown(ctx: ActionContext, wordId: string, mode: StudyMode, now: Date): Promise<void>;
  export function resetWord(ctx: ActionContext, wordId: string, now: Date): Promise<void>;
  export function setWordSuspended(ctx: ActionContext, wordId: string, suspended: boolean, now: Date): Promise<void>;
  export function undoLast(ctx: ActionContext, now: Date): Promise<string[]>; // card ids changed; [] if nothing to undo
  ```

**`appendEvents`:**
1. Read the existing events of the affected card IDs, then `await ctx.pool.ensure([ctx.retention, ...their retentions])`. This happens **before** the transaction.
2. `db.transaction('rw', db.events, db.cards, …)`:
   - `bulkAdd` the new events with `id: crypto.randomUUID()`, `at: now.toISOString()`, `deviceId`, `retention: ctx.retention`, `answerMs ?? 0` and `scheduled: true`;
   - then, per affected card, re-read its events and `replayCard`: `put` the result, or `delete` the row if the result is `undefined`.

   No other `await` happens inside the transaction.

`markWordKnown`, `resetWord` and `setWordSuspended` write one event per direction in a single `appendEvents` call.

**`undoLast`:** walk events by `at` descending (Dexie `orderBy('at').reverse()`) and keep a set of undone IDs (an undo event is always newer than its target). Find the first non-undo event that isn't undone. Its `at` marks the action. Collect every non-undo, non-undone event with that same `at`, append one `undo` event per target (`cardId` = the target's, `mode: 'manual'`), and return the distinct card IDs.

- [ ] **Step 1: Write the failing tests** (`import 'fake-indexeddb/auto'`; each test runs `createDb(\`t-${crypto.randomUUID()}\`)`; pool ensured for `[0.9]`; `ctx` with `retention: 0.9`; `T0`…`T4` = `Date`s one minute apart from `2026-11-12T09:00Z`; `good = { wordId: 'perro-n', direction: 'es-en', rating: 'good', mode: 'daily', answerMs: 0 } as const`)

```ts
// db.test.ts
it('device id is created once', async () => { expect(await getDeviceId(db)).toBe(await getDeviceId(db)); });
it('settings default, save a patch, and normalise', async () => {
  expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
  expect(await saveSettings(db, { newPerDay: 99 })).toMatchObject({ newPerDay: 50 });
  expect((await getSettings(db)).newPerDay).toBe(50);
});
// actions.test.ts
it('grading writes one event and the replayed card', async () => {
  const s = await gradeCard(ctx, { wordId: 'perro-n', direction: 'es-en', rating: 'good', mode: 'daily', answerMs: 900 }, T0);
  expect(await db.events.count()).toBe(1);
  expect(await db.cards.get('perro-n:es-en')).toEqual(s);
  expect(s).toEqual(replayCard(s.id, await db.events.toArray(), pool));
});
it('a card read back from IndexedDB can be graded again (Dates survive)', async () => {
  await gradeCard(ctx, { ...good }, T0);
  const stored = (await db.cards.get('perro-n:es-en'))!;
  expect(stored.fsrs.dueAt).toBeInstanceOf(Date);
  await expect(gradeCard(ctx, { ...good }, stored.fsrs.dueAt)).resolves.toMatchObject({ fsrs: { reps: 2 } });
});
it('event and card commit together: a replay failure leaves no event', async () => {
  const broken = { ...ctx, pool: { ensure: async () => {}, get: () => { throw new Error('boom'); } } };
  await expect(gradeCard(broken, { ...good }, T0)).rejects.toThrow('boom');
  expect(await db.events.count()).toBe(0);
  expect(await db.cards.count()).toBe(0);
});
it('markWordKnown writes both directions with one timestamp', async () => {
  await markWordKnown(ctx, 'perro-n', 'daily', T0);
  const ev = await db.events.toArray();
  expect(ev.map((e) => e.cardId).sort()).toEqual(['perro-n:en-es', 'perro-n:es-en']);
  expect(new Set(ev.map((e) => e.at)).size).toBe(1);
  expect((await db.cards.toArray()).every((c) => c.markedKnown)).toBe(true);
});
it('undo after mark-known restores both directions to no row', async () => {
  await markWordKnown(ctx, 'perro-n', 'daily', T0);
  expect((await undoLast(ctx, T1)).sort()).toEqual(['perro-n:en-es', 'perro-n:es-en']);
  expect(await db.cards.count()).toBe(0);
});
it('two undos walk back two actions; a third finds nothing', async () => {
  await gradeCard(ctx, { ...good }, T0);
  await gradeCard(ctx, { ...good, wordId: 'gato-n' }, T1);
  expect(await undoLast(ctx, T2)).toEqual(['gato-n:es-en']);
  expect(await undoLast(ctx, T3)).toEqual(['perro-n:es-en']);
  expect(await undoLast(ctx, T4)).toEqual([]);
  expect(await db.cards.count()).toBe(0);
});
it('reset and suspend are word-level', async () => { /* both cards New after reset; both suspended after setWordSuspended(true) */ });
it('a retention change applies to new events only', async () => {
  // grade at 0.9; ctx2 = { ...ctx, retention: 0.8 } grades another card → each event stores its own retention and replays with it
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/db`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `db.ts` and `actions.ts`**

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/db`
Expected: PASS. If Dexie reports `TransactionInactiveError`, something inside the transaction awaits a non-Dexie promise. Move that work before the transaction.

- [ ] **Step 5: Commit**

```bash
git add src/db
git commit -m "feat(db): Dexie schema, atomic event append with replay, word actions, undo"
```

---

### Task 6: Word loader and daily-session query

**Files:**
- Create: `src/data/words.ts`, `src/data/words.test.ts`, `src/db/dailySession.ts`, `src/db/dailySession.test.ts`

**Interfaces:**
- Consumes: `buildDailySession` (Task 4), `AppDb`/`getSettings` (Task 5).
- Produces:
  ```ts
  // src/data/words.ts
  export function loadWords(fetchFn?: typeof fetch): Promise<Word[]>;
  // fetches /data/index.json, then each distinct `chunk` once as /data/<chunk>; returns all words sorted by freqRank.
  // Throws Error(`Failed to load ${url}: ${status}`) on a non-ok response.
  // src/db/dailySession.ts
  export function loadDailySession(db: AppDb, words: readonly Word[], now: Date): Promise<DailySession>;
  // cards = db.cards.toArray(); todayEvents = events where at >= studyDayStart(now).toISOString(); settings = getSettings(db)
  ```

- [ ] **Step 1: Write the failing tests**

```ts
// words.test.ts: a stub fetch serving files read with node:fs from public/data
it('loads every chunk once, sorted by frequency', async () => {
  const calls: string[] = [];
  const words = await loadWords(stubFetch(calls));
  expect(calls.filter((u) => u.endsWith('words-0001-1000.json'))).toHaveLength(1);
  expect(words.length).toBeGreaterThanOrEqual(1000);
  expect(words.map((w) => w.freqRank)).toEqual([...words.map((w) => w.freqRank)].sort((a, b) => a - b));
  expect(new Set(words.map((w) => w.id)).size).toBe(words.length);
});
it('reports a failed chunk with its URL', async () => {
  await expect(loadWords(stubFetch([], { failChunk: true }))).rejects.toThrow('/data/words-0001-1000.json');
});
// dailySession.test.ts (fake-indexeddb)
it('a graded card leaves the queue and buries nothing else; doneToday counts it', async () => {
  // grade words[0] es-en good at NOW → loadDailySession(db, words, NOW): words[0] absent, newToday 1, doneToday 1, 9 new cards
});
it('ignores events from before the study day started', async () => {
  // grade at yesterday 10:00 → today: doneToday 0
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/data src/db/dailySession.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `loadWords` and `loadDailySession`**

- [ ] **Step 4: Run them to verify they pass, then run the full suite**

Run: `npm test && npm run typecheck && npm run lint && npm run format:check`
Expected: all pass. The existing 147 tests stay green.

- [ ] **Step 5: Check the bundle stays in budget**

Run: `npm run build`
Expected: succeeds. Nothing in 2a is imported from `main.tsx` yet, so the entry chunk is unchanged. (ts-fsrs is about 17 KB gzipped; 2b will add it.)

- [ ] **Step 6: Commit**

```bash
git add src/data src/db
git commit -m "feat: word loader and daily session query"
```

---

### Task 7: Record decisions in PLAN.md and CLAUDE.md

**Files:**
- Modify: `PLAN.md`, `CLAUDE.md`

- [ ] **Step 1: Update `PLAN.md`**
  - Status line: `Phase 2a done` with today's date.
  - §1 table, Scheduling row: "FSRS-7 via `ts-fsrs` 6.0.0 `DefaultScheduler` (pinned exactly; fuzz on, seeded per card)".
  - §1 defaults:
    - "I already know this" and manual mark-known are word-level (both directions) and push 180 days;
    - mark-known doesn't use up the new-card budget;
    - the daily queue order (Decision 8).
  - §5.2:
    - `CardState` gains `introducedAt?` and `passedAt?`, and `fsrs` is the ts-fsrs v6 card (camelCase, `Date` fields);
    - rows are lazy (Decision 3);
    - `mode` adds `'placement' | 'manual'`;
    - `Settings` lists the four fields with ranges (Decision 10), and the theme stays in localStorage.
  - §7 Phase 2:
    - split into 2a/2b/2c (Decision 1);
    - leech flag and placement sort are in (placement UI in 2b);
    - F30's backup reminder moves to Phase 4, and "Report a problem" moves to Phase 5 (also note it in §6.2 and §8 items 1, 6, 8).
  - "Carried over into Phase 2":
    - mark the `content-type` fix and the `.tmp` ignore as done;
    - add for 2b: "`cache.add()` stores any 2xx response, including the SPA's HTML fallback for a missing clip. The player must check `content-type: audio/mpeg` before caching (`fetch` + `cache.put`)."
  - §11: the Spanish-level question is resolved (placement sort in the MVP). The CEFR-on-front question is resolved by the visual spec (level chip on the front).

- [ ] **Step 2: Update `CLAUDE.md` "Where things live"**

Add:
- Domain logic lives in `src/domain/` (pure; takes `now`).
- Dexie lives in `src/db/` (`db.cards` is written only by `appendEvents`).
- `ts-fsrs` is pinned exactly, because replay determinism depends on the version. Upgrading it needs a migration note.

Add to "Environment": DB tests use `fake-indexeddb/auto` and `// @vitest-environment node`.

- [ ] **Step 3: Verify and commit**

Run: `npm run format:check`
Expected: pass.

```bash
git add PLAN.md CLAUDE.md
git commit -m "docs: Phase 2a decisions (split, FSRS-7, replay fields, queue order, scope moves)"
```

- [ ] **Step 4: Ask before merging**

Ask the user whether to merge `phase-2a-core` into `main` and push. A push deploys, but 2a changes nothing visible except the audio cache header check.
