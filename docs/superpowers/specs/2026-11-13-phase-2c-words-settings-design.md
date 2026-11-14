# Phase 2c: Words, Settings and Data — Design

> Status: **Approved; implemented on branch phase-2c-words-settings** · 2026-11-14
> Implements: `PLAN.md` §7 Phase 2, plan **2c**: word list (F13–F15, F7 leech flag), settings (F29), export/import (F30, without the reminder), the iOS install sheet (N3), `storage.persist()` (N4). It also covers the 2c follow-ups in PLAN §7 (rebuild the `ActionContext` after a settings change; the offline example-audio bug).
> Builds on: Phase 2a (`src/domain/`, `src/db/`) and 2b (`src/app/`, `src/features/`, `src/ui/`, `src/audio/player.ts`). Visual spec: `docs/superpowers/specs/2026-11-11-visual-design-design.md`.
> Mockups: https://claude.ai/artifact/WRE2azvjqiRWwbwJjYfbhG, row **G · Pizarra viva**: `G-List2c`, `G-WordDetail`, `G-Settings`, `G-Install`.

## 1. Intent

2c completes the MVP. After it ships, the Phase 2 gate starts: a week of daily offline reviews on the iPhone without issues.

What the user wants from each part, in their words where possible:
- **Word list:** "search (as it is on the mockup) and also filter the list by topics/themes. When clicking a word, I want a detailed information of the word (all the information we already have), such as level, translation, phrase example." Plus the progress info and the manual buttons.
- **Settings:** the study settings, the theme, and the data tools in one place.
- **Export/import:** a real backup. Import must never lose progress, and the backup includes settings.
- **Install help:** iOS has no install prompt, so the app explains how.

## 2. Goals, non-goals, anti-goals

**Goals**
- Find any word fast: search ignores accents and case, and searches Spanish and English.
- Browse by topic, status and level.
- Open a word and see everything: data, audio, and progress in both directions.
- Suspend, reset or mark a word known from its detail page, and undo it.
- Change settings and have them apply at once, including in an open review.
- Export a backup file and import it on the same or another device without losing anything.
- Make offline use dependable: the install sheet, persistent storage, and audio that plays offline.

**Non-goals**
- Accent strictness (F29): it only matters for typed answers (Phase 3).
- The backup reminder (F30): Phase 4.
- Editing word content, adding words, or user notes and mnemonics.
- Sync between devices (Phase 7). Import-merge is the manual stand-in.
- Part-of-speech filter: not asked for.

**Anti-goals**
- **Import that silently drops progress.** Merge only adds; nothing in the phone's history is removed or overwritten.
- **A word list that disagrees with the review screen** about what is due or known. Both read the same card states.
- **Settings that look saved but don't apply until a restart.**

## 3. Decisions

| Area | Decision |
|---|---|
| Word status (list) | **The ES→EN card's status**, or `suspended` when the word is suspended. EN→ES progress shows on the detail page only. Recorded in PLAN §1, with a "revisit" item in §11. Why: otherwise simple words already known in ES→EN show as `new`, because EN→ES only unlocks later. |
| Filters | Status (All, New, Learning, Known, Leeches), level (A1–C2, via a "Level ▾" chip), topic (a second chip row). Filters combine (AND). Search combines with filters. |
| Detail page | All word fields, both clips, per-direction progress, recent answers, and three word-level buttons. |
| Manual actions | Suspend/Unsuspend, Reset, Mark as known act on the **whole word** (both directions) through 2a's `setWordSuspended`, `resetWord` and `markWordKnown` (`mode: 'manual'`). Each can be undone. Reset asks for confirmation first. |
| Leech | A word is a leech when either direction's card has `leech: true` (lapses ≥ 8). It gets a "Leech" tag in the list, a "Leeches" filter, and a warning line plus Suspend on the detail page. |
| Export delivery | **Share sheet first, download as fallback:** `navigator.share({ files: [file] })` when `navigator.canShare({ files })` is true, otherwise an `<a download>` of a Blob URL. Reason: in an installed iOS app, plain downloads often open in an unhelpful preview. |
| Import | **Merge by event ID:** add the events the phone lacks, then rebuild every affected card by replay, in one transaction. Importing the same file twice changes nothing. Settings and theme from the file are applied. |
| Settings | Saved on every change and applied immediately. The app-level provider rebuilds the `ActionContext` (retention) and exposes the new settings to every screen. |
| Navigation | A tab bar docked to the bottom edge (Today · Words · Settings) on `/`, `/words`, `/words/:id` and `/settings`. It is hidden on `/review` and `/placement`. |
| Install help | An apricot banner on Today when running in iOS Safari outside the installed app. It opens a bottom sheet with three steps. The same sheet opens from Settings. |
| Persistent storage | `navigator.storage.persist()` is called once at start-up if `persisted()` is false. Settings shows the result. |

## 4. Approaches considered

1. **Export delivery.**
   - **Picked:** share sheet with a download fallback (works well in the installed iOS app).
   - **Rejected:** download only (simpler, but often stuck in a preview on iOS standalone).
2. **Import.**
   - **Picked:** union of events by ID, then replay, in one transaction. It keeps the event log as the source of truth, never loses anything, and is reusable for Phase 7 sync.
   - **Rejected:** "newest card state wins" merging. It can contradict the history and breaks the "rebuildable by replay" rule.
3. **Word list data.** In-memory filtering of about 1,000 words. No search index; the dataset is small. (One sensible way.)
4. **Settings application.** Live update through the provider. (One sensible way: a restart-to-apply model is an anti-goal.)

## 5. Screens

Layout, sizes and copy follow the mockups. Tokens come from `src/design/tokens.css` only.

### 5.1 Tab bar (visual spec §3.2)
- **Container:** docked to the bottom edge, full width (changed from floating on 2026-11-14): `surface`, a `line` top border, 16 px side padding, the bottom safe area below the tabs.
- **Tabs:** Today, Words, Settings, with icons as in the mockups. The active tab is `primary-soft` with `primary` and 800 weight, plus `aria-current="page"`.
- **Space:** screens with the tab bar reserve bottom padding so content never sits under it.
- **Today:** gains the tab bar too.

### 5.2 Words `/words` (mockup `G-List2c`)
- **Header bubble** (182 + top safe area):
  - "Words" (28/800) and "N of 1,000 known" (14/700 `header-muted`). N counts words whose status is `known`; the total is the word count.
  - The search field (52 px, placeholder "Search Spanish or English", `aria-label` "Search words").
- **Search:**
  - accent- and case-insensitive (`NFD`, strip combining marks, lower-case);
  - matches the start of any word in the lemma, the article+lemma, the feminine form, or any English translation;
  - an empty query matches everything.
- **Status chip row:**
  - All · New · Learning · Known · Leeches · Level ▾. Selecting one status chip deselects the others; All clears the status filter.
  - Level ▾ opens a small menu (A1–C2 plus "All levels"); the chip shows the chosen level, e.g. "A2 ▾".
- **Topic chip row:** "All topics" followed by the 28 topics using the existing `TOPIC_LABELS` map, in the taxonomy order. Single-select.
- **List panel** as in visual spec §3.2:
  - rows show the article (muted) and lemma (17/700), the first translation (13 `muted`), an optional "Leech" tag, and the status pill;
  - sorted by frequency rank;
  - the whole row is a link to `/words/:id`.
- **Empty result:** "No words match." with a "Clear filters" button.
- **Return state:** the search query and filters survive a trip to a word and back (kept in the URL search params, so Back restores them).
- **Performance:** for about 1,000 rows, render them all (no virtualisation) unless a test shows the list rendering in over 100 ms on the iPhone; this is checked manually.

### 5.3 Word detail `/words/:id` (mockup `G-WordDetail`)
- **Header bubble:**
  - "‹ Words" back link (to `/words` with the previous search params) and the word's status pill;
  - article and lemma (34/800, `lang="es"`) with a speaker for the word clip;
  - "pos label · level · first topic" (14/600 `header-muted`), plus any further topics after the first.
- **Info panel** (`surface`, radius 26):
  - all translations joined with ", " (26/800), with `enNote` beneath;
  - a forms line when present: "Plural: …", feminine (as on the card, F2), and the `formOf.description` for irregular-form cards, with links to each lemma in `formOf.lemmaIds` that exists in the data;
  - the example panel (Spanish and English) with its own speaker.
- **Progress panel**, one row per direction ("Spanish → English", "English → Spanish"):
  - the status pill (card-level status);
  - a detail line:
    - **New:** "Not started" (ES→EN) or "Unlocks after Spanish → English is passed" (EN→ES, when locked);
    - **Learning/Known:** "Next review {weekday d Mon} · {reps} reviews · {lapses} lapses" (singular forms for 1), where "next review" is `fsrs.dueAt` in local time and "today" or "tomorrow" is used when apt;
    - **Suspended:** "Suspended".
  - **Recent answers:**
    - the last 10 live `review` events across both directions, newest first, each as "{d Mon} · {Knew it | Forgot | Easy} ({direction short: ES→EN | EN→ES})";
    - mark-known, reset, suspend and unsuspend events appear as "Marked known", "Reset", "Suspended" and "Unsuspended";
    - shows "No answers yet." when there are none.
- **Leech warning** (when a leech): "You've forgotten this word 8+ times. Suspend it, or reset it to start fresh." in `accent-deep`.
- **Buttons:**
  - Suspend (or "Unsuspend" when suspended), Reset, and Mark known. Mark known is hidden when the ES→EN card is already `known` via `markedKnown`.
  - **While the word is suspended**, only Unsuspend is enabled; Reset and Mark known are disabled with the hint "Unsuspend first". *(My call: replay clears `suspended` only on `unsuspend`, so resetting or marking a suspended word would leave it hidden from review forever. This keeps replay unchanged.)*
  - Reset opens a confirm dialog: "Reset this word? Its progress in both directions starts again from new." with Cancel and Reset.
  - After any action, an inline note ("Marked as known.", "Reset.", "Suspended.", "Unsuspended.") with an **Undo** button shows for 6 s.
  - **Undo is scoped to that action:** it undoes exactly the events the button just appended, by ID, not "the newest action". *(My call: global `undoLast` could undo an imported or later event instead.)* So the word actions return the IDs they appended (§6.2).
  - Actions are serialised; while one is in flight the buttons are disabled.
- **Unknown id** (e.g. a retired word): "This word isn't in the word list." with a link back.

### 5.4 Settings `/settings` (mockup `G-Settings`)
- **Study:**
  - **New words per day:** stepper, 0–50, with "Each direction" underneath.
  - **Max reviews per day:** a select with Unlimited, 50, 100, 150, 200, 300 and 500 (Unlimited stores `null`).
  - **Target retention:** a range slider, 80–95 % in steps of 1, with the caption "Lower means fewer reviews; higher means stronger memory."
  - **Autoplay word audio:** a switch.
- **Appearance — Theme:** a segmented control (Light, Dark, System). It uses `src/design/theme.ts` (localStorage `sfc.theme`) and applies immediately.
- **Your data:**
  - **Export progress** and **Import progress** buttons;
  - "Last export: {date | never}" and "Import merges; it never deletes.";
  - the storage line: "Storage kept by the browser" (✓, `primary`) or "Storage may be cleared by iOS; export regularly." (`accent-deep`);
  - "Audio saved for offline: {n} of {total} clips" (the diagnostic for §8);
  - a **Save all audio for offline (39 MB)** button (user decision, 2026-11-13):
    - it caches every word and example clip through the player's `ensureCached`, 3 at a time, skipping clips already cached;
    - while running it shows "Saving audio… {n} of {total}" and a **Cancel** button;
    - when done it shows "All audio saved." and the button is hidden;
    - failures (offline, storage full) stop the run with "Couldn't save all audio ({n} of {total} saved). Try again on Wi-Fi.";
    - the run survives leaving Settings, because it lives in the provider and stops when the app closes;
    - the size shown comes from a constant, updated when audio changes.
- **Add to Home Screen:** a row that opens the install sheet (§5.5).
- **Saving:** every change calls the provider's `updateSettings(patch)`. A failed save shows "Couldn't save the setting." inline and restores the shown value.

### 5.5 Install help (mockup `G-Install`)
- **Banner on Today:**
  - shown when `isIosSafari && !isStandalone`;
  - copy: "Install the app for offline use ›", styled apricot (`accent-soft` / `accent-deep`);
  - a small "×" hides it for good (localStorage `sfc.installBannerHidden`).
- **Bottom sheet:**
  - a modal dialog with a scrim, the title "Add to your Home Screen", one intro line and three numbered steps (copy as the mockup), and **Got it**;
  - it closes on Got it, on a scrim tap, or on Escape;
  - focus moves into the dialog and returns after.
- **Detection:**
  - `isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true`;
  - `isIosSafari` = an iPhone/iPad user agent (including iPadOS's desktop UA with touch points) and not an in-app browser. A simple UA check is acceptable for a personal app.

## 6. Data and logic

### 6.1 Domain (`src/domain/`, pure, takes `now` where time matters)
- **`wordStatus(word, cards)`:** returns `'new' | 'learning' | 'known' | 'suspended'`. It is `suspended` when the ES→EN card is suspended; otherwise `cardStatus(esEnCard)`.
- **`isLeech(word, cards)`:** true when either direction's card has `leech`.
- **`normalizeForSearch(s)`** and **`matchesQuery(word, query)`:** per §5.2.
- **`filterWords(words, cards, { query, status, level, topic })`:** returns the filtered words in frequency order. `status` is `'all' | 'new' | 'learning' | 'known' | 'leech'`.
- **`recentAnswers(events, limit)`:** builds the detail page's history list from live events, per §5.3.

### 6.2 Database (`src/db/`)

Implemented names: `loadCardMap` (for `loadWordListState`), `parseBackup` + `mergeBackupEvents` (for `importProgress`), `exportProgress(db, deviceId, theme, now)`.

- **`loadWordListState(db)`:** returns all `CardState` rows. It is one read; filtering happens in memory.
- **`loadWordDetail(db, wordId)`:** returns both cards' `CardState` and the events of both card IDs.
- **`exportProgress(db, now)`:** returns the export object (§7).
- **`importProgress(ctx, file, now)`:** merges per §7 and returns `{ added, cardsUpdated }`.
- **`rebuildCards(ctx, cardIds)`:** re-replays the given cards from their events inside one `rw` transaction, writing or deleting rows. It is the **second writer of `db.cards`** besides `appendEvents`; both go through `replayCard`, and CLAUDE.md's rule is updated to say so. Schedulers for every retention in the events are `ensure`d before the transaction.
- **Event IDs from actions:** `appendEvents`, `markWordKnown`, `resetWord` and `setWordSuspended` return the IDs of the events they appended.
- **`undoEvents(ctx, ids, now)`:** appends one `undo` event per given live event ID (each with its target's `cardId`), via `appendEvents`. It is used by the detail page's scoped Undo; the review screen keeps `undoLast`.
- **Meta keys:** `lastExportAt` (ISO).

### 6.3 Settings application
- `AppDataProvider` holds `settings` in state and exposes `updateSettings(patch): Promise<Settings>`.
- `updateSettings` calls `saveSettings`, then:
  - sets state;
  - rebuilds `ctx` with the new retention (ensuring the scheduler for it first).
- Screens read `settings` and `ctx` from `useAppData()`. The review session hook therefore picks up a changed `newPerDay` or `maxReviews` on its next reload, and new grades use the new retention.

### 6.4 Persistent storage
- On start-up (after the app data opens): `if (!(await navigator.storage?.persisted?.())) await navigator.storage?.persist?.()`.
- The result is held in the provider for Settings to show.
- Missing APIs count as "not persisted", with no error.

## 7. Export and import format

```json
{
  "app": "spanish-flash-cards",
  "format": 1,
  "exportedAt": "2026-11-13T19:00:00.000Z",
  "deviceId": "…",
  "settings": { "newPerDay": 10, "maxReviews": null, "retention": 0.9, "autoplay": true },
  "theme": "system",
  "events": [ /* every ReviewLog row, unchanged, including undo events */ ]
}
```

- **File name:** `spanish-flash-cards-YYYY-MM-DD.json`, MIME `application/json`.
- **After a successful export** (the share completed or the download started), store `lastExportAt`. A cancelled share stores nothing and shows nothing.
- **Import:**
  1. **Choose:** the user picks a `.json` file (`<input type="file" accept="application/json,.json">`).
  2. **Validate:**
     - check `app` and `format === 1`;
     - check each event has the `ReviewLog` fields with the right types **and valid values**:
       - `kind`, `rating` and `mode` from the known enums;
       - `rating` present exactly when `kind` is `review`, and `undoes` present exactly when `kind` is `undo`;
       - `retention` between 0.70 and 0.99;
       - `cardId` parseable by `parseCardId`;
       - `at` a valid date.
       
       *(My call: anything else could crash replay or write bad card rows.)*
     - check `settings` with `normalizeSettings` and `theme` against `light | dark | system`;
     - normalise `at` to a canonical `toISOString()`, since replay sorts `at` as strings.
     - Anything invalid aborts the import with "This file isn't a Spanish Flash Cards backup." or "This backup has a problem: {short reason}." Nothing is written.
  3. **Merge:** in one transaction, add the events whose `id` isn't present (`bulkAdd` of the new ones), then `rebuildCards` for every card ID that gained events. Events for words no longer in the data are kept (retired words are already handled).
  4. **Settings:** apply the file's `settings` through `updateSettings`, and its `theme` through `theme.ts`.
  5. **Report:** "Imported {added} new actions. {cardsUpdated} cards updated." or "Nothing new to import." when `added` is 0, followed by "Settings restored from the backup." (the user agreed the import applies the file's settings).
- **Undo** after an import is not offered. The merge only adds, and per-action undo would be confusing.

## 8. Offline example audio (PLAN §7 known bug)

- **Symptom (iPhone, airplane mode):** the example speaker shows "Audio unavailable"; the word clip plays; online, both work.
- **What we know:**
  - the review screen prefetches the word **and** example clips of the first 50 queue items, once per visit;
  - the placement screen prefetches word clips only;
  - Today prefetches the first item's two clips.
- **This falls short of PLAN N1** ("the next ~50 new cards plus all due cards are prefetched"). Cards beyond the first 50, and any visit cut short before the prefetch finished, leave example clips uncached.
- **Plan:**
  1. **Diagnose on the device first:** the new Settings line "Audio saved for offline: n of total" shows what's cached. Reproduce by reviewing online, then checking the count, then going to airplane mode. The plan's task uses systematic debugging; the fix follows the cause found.
  2. **Align prefetch with N1 regardless:**
     - the review screen prefetches the word and example clips of **all due cards plus the next 50 new cards**;
     - placement prefetches example clips too;
     - prefetch re-runs when the queue reloads after a visibility change.
  3. **Decided (2026-11-13):** a "Save all audio for offline (39 MB)" button in Settings (§5.4) caches all 2,363 clips. Offline audio then never depends on what was prefetched.

## 9. Error handling
- **Word list:** a load failure shows "Couldn't load your progress." with Retry. The word data itself is already loaded by the provider.
- **Detail actions:** a failed write shows "Couldn't save. Try again." inline, with the buttons re-enabled (same copy as review).
- **Export failure** (Blob creation failing): "Couldn't export. Try again." A share error other than a cancel falls back to a download (changed in implementation, 2026-11-13).
- **Import:** see §7. A failure inside the transaction writes nothing.
- **Persistence APIs missing:** this counts as "not persisted", with no error.

## 10. Testing
- **Unit (domain):**
  - `wordStatus`: a suspended word, ES→EN driving the status, EN→ES ignored;
  - `isLeech`;
  - search normalisation: "cancion" finds canción; "el perro" and "perro" match; English matches;
  - `filterWords` combinations;
  - `recentAnswers` (undone events excluded, labels, limit).
- **Unit (db, fake-indexeddb):**
  - export contains every event plus the settings;
  - **import:**
    - into an empty DB rebuilds cards equal to the source DB's cards;
    - the same file twice gives `added: 0`;
    - merging two diverged histories keeps both sides' events and replays them;
    - invalid files write nothing;
    - a non-canonical `at` is normalised;
  - `rebuildCards` deletes rows whose events are all undone.
- **Component (jsdom + fake-indexeddb):**
  - word list: search, chips, leech tag, "N of 1,000 known", empty state, and filters restored after Back;
  - detail: fields, both speakers, progress lines, recent answers, Reset confirm, each action plus Undo, serialised taps;
  - settings: each control saves and the provider state updates, an open review's new-card count changes after `newPerDay` changes, theme applies, export calls share or the download fallback, and import reports counts;
  - install banner: visibility rules and dismissal; the sheet opens from Settings;
  - **save all audio:**
    - progress counts up;
    - Cancel stops it;
    - already-cached clips are skipped;
    - a failure shows the message with the saved count.
- **E2E (Playwright):**
  - tab navigation across Today, Words and Settings;
  - search for "cancion" opens canción's detail and Back restores the search;
  - mark known on the detail page, then Undo;
  - change new words per day to 5 and Today shows 5 new words;
  - export then import round-trip (download fallback in Chromium) gives "Nothing new to import.";
  - layout: no horizontal scroll at 320 px and the tab bar never covers content.
- **Manual (iPhone):**
  - the share-sheet export saves to Files and the import from Files works;
  - the install banner shows in Safari and is gone in the installed app;
  - the storage line;
  - the offline example audio after the §8 fix;
  - word-list scrolling smoothness.

## 11. Docs
- **PLAN.md:**
  - §7 Phase 2: mark 2c done and mark the "For 2c" note done;
  - the example-audio known bug: done, with the cause found;
  - add the 2c manual checks.
- **Visual spec:** §3.2 gains the second chip row, the leech tag and the "Level ▾" chip; §3.4 lists the newly designed screens (mockups `G-List2c`, `G-WordDetail`, `G-Settings`, `G-Install`).
- **CLAUDE.md:** `db.cards` is written only by `appendEvents` **and `rebuildCards`** (both via replay), and the new screen folders are listed.

## 12. Left to the builder
- Icon artwork beyond what the mockups show.
- Exact list virtualisation (none unless needed, §5.2).
- Component file splits.
- The UA-sniffing details.
- How the "Level ▾" menu is built (native `<select>` styled as a chip is fine).

## Calls made while writing this spec (for review)
- While a word is suspended, only Unsuspend is enabled on the detail page (§5.3).
- The detail page's Undo is scoped to the events its button wrote (§5.3, §6.2).
- The import validator rejects out-of-range values and unknown enums (§7).
- Import applies the file's settings and says so in its report (§7).
- Topic chips are single-select; status and level are single-select too, and the three combine (§5.2).
- Max reviews is a select of fixed values rather than free entry (§5.4).
- The install banner's "×" hides it for good (§5.5).
- Recent answers include mark-known, reset and suspend events, labelled (§5.3).
