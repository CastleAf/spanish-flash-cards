# Spanish Flash Cards — Plan

> Status: **Phases 2 and 5a (5,000 words) done; Phases 3 (study modes), 4 (progress) and 6 (grammar) built; next: Phase 5b** · Last updated: 2026-12-27
> Owner: CastleAf · Repo: `CastleAf/spanish-flash-cards`

A mobile-first, installable, offline-capable PWA for learning **Spain Spanish (es-ES)** vocabulary with spaced repetition, native-quality audio, and a grammar/conjugation reference. It is built for personal use first, and designed so it can become a **public (possibly paid) product** later.

---

## 1. Decisions so far

| Area | Decision |
|---|---|
| Audience | Me first, designed to go public later (licensing, landing page, accounts matter) |
| Reference language | English (cards are ES ↔ EN) |
| Primary device | iPhone (iOS Safari PWA constraints apply; see §9) |
| Data storage | Local-first (IndexedDB) with export/import; login + cloud sync in a later phase |
| Card direction | Both directions, scheduled separately: ES→EN (recognise) and EN→ES (produce) |
| Grading | Swipe: left = forgot, right = knew it, up = too easy |
| Scheduling | FSRS-7 via `ts-fsrs` 6.0.0 `DefaultScheduler` (pinned exactly; fuzz on, seeded per card). Learning steps 1m, 10m; relearning step 10m. A new card rated Again is due in 1 minute, and rated Good in 5 days. A Review card rated Again goes to relearning and comes back after a delay FSRS-7 chooses, from 10 minutes up to a day or more (a lapsed mature card may not come back the same day) |
| Session modes | Daily review · Endless random practice · Practice by topic/level · Typed answer / quiz |
| Dataset | Scripted pipeline: open sources + LLM enrichment, versioned JSON in repo |
| Word unit | Lemmas + key irregular forms as their own cards (`hay`, `fue`, `voy`…) |
| Card fields | Word + article/gender + part of speech + EN translation(s) + example sentence (ES+EN) + audio |
| Audio | Pre-generated neural TTS (Azure Speech, paid S0 tier, voice `es-ES-ElviraNeural`), one static MP3 per unique text (the bare word, and the example sentence), cached offline |
| Icons on cards | None (moved to the backlog, §2.9) |
| Accents in typed answers | Accepted but flagged ("Mind the accent: canción"); a setting switches to strict |
| New word order | By frequency (most common first) |
| Grammar | Verb search + full tables (incl. *vosotros*), rules per tense, conjugation drills, general grammar topics |
| Progress | Streak + daily goal, stats dashboard, word list with status, daily reminders (later phase) |
| Stack | Vite + React + TypeScript + Tailwind + `vite-plugin-pwa` + Dexie + `ts-fsrs` |
| Hosting | Cloudflare Workers static assets (app; Pages is now part of Workers). Audio is served as static assets with the app until the 20,000-file limit nears (around 10k words, Phase 5), then moves to Cloudflare R2 on a custom domain |
| Enrichment cost | Done in Claude Code batches (no API key), validated by scripts; Azure TTS paid S0 tier (under $1 per 1,000 words) |
| Visual style | "Pizarra viva": slate blue + apricot on near-white, Manrope, soft tinted shadows. Spec: `docs/superpowers/specs/2026-11-11-visual-design-design.md` |
| MVP | Core loop (see Phase 2) |

### Defaults picked during planning (change any of these)
- **New words per day:** 10 (setting: 0–50). **Max reviews per day:** unlimited (setting).
- **Day boundary:** a study day rolls over at 04:00 local time (not midnight, not UTC). "Today" for new-card limits, sibling burying, streaks and the daily goal all use this boundary.
- **"Known" status (word list):** a card is `known` when it is in FSRS `Review` state with a scheduled interval ≥ 21 days, or was marked known manually. `learning` = FSRS `Learning`/`Relearning`, or `Review` under 21 days.
- **One status per word (word list), decided 2026-11-13:** a word's status is its ES→EN card's status (or `suspended` when the word is suspended). The EN→ES card's progress shows only on the word's detail page. Why: otherwise simple words already known in ES→EN would still show as `new`, because EN→ES only unlocks after ES→EN is passed. To revisit (see §11).
- **EN→ES card unlock:** the production card for a word is introduced only after its ES→EN card's first successful review, so beginners aren't overloaded.
- **Sibling burying:** the two directions of the same word are never shown on the same day.
- **"I already know this" and manual mark-known** are word-level: one event per direction, both with the same time. Each card is pushed 180 days out. Marking known doesn't use up the new-card budget. A later `Again` clears the mark.
- **Daily queue order:**
  1. Due reviews, most overdue first: Review-state cards due before the next 04:00, plus (re)learning cards due now.
  2. New cards in frequency order (ES→EN before EN→ES at equal rank), capped per direction: new ES→EN cards at new-per-day minus ES→EN cards introduced today, and new EN→ES cards likewise.
  3. (Re)learning cards due later today, soonest first, so "it comes back later today" holds and the session can finish in one sitting.

  Then siblings are buried: a card is dropped if its sibling has a live review today or appears earlier in the queue. Suspended cards and cards whose word was retired are skipped. Max reviews (when set) caps the Review-state cards of part 1 (never the (re)learning cards due now), minus the reviews already done today. A card reviewed today counts toward the cap unless it was introduced today.
- **Swipe → FSRS rating:** left = `Again`, right = `Good`, up = `Easy` (`Hard` is not used).
- **Practice modes and the schedule:** Endless / topic practice only update FSRS when the card is actually due; otherwise they're "free practice" and are logged but don't reschedule. Free practice counts toward no daily number or limit (Today stats, max reviews, sibling burying). Never-studied words may appear, always as free practice, so they stay `new` (decided 2026-12-27). Typed/quiz answers in the daily session map to: wrong → `Again`, correct (or accent-flagged) → `Good`.
- **Target retention:** 90% (FSRS `request_retention = 0.9`, setting 80–95%).
- **Audio:** autoplay the Spanish word when the Spanish side is shown (setting); tap to replay; long-press for slow speed.
- **App UI language:** English.
- **Demo / landing page:** because the app is local-first, "Try it" on the landing page just opens the app as a guest with full functionality. An account is only needed later for sync.

---

## 2. Functional requirements

### 2.1 Flashcards (core)
- **F1** Card front shows the prompt (ES word + article + audio for ES→EN, or the EN meaning for EN→ES); a tap anywhere on the card flips it, in either direction (buttons on the card, such as audio, keep their own action).
- **F2** Card back shows: the Spanish word with article (`el perro`; noun cards also show the feminine counterpart when one exists, e.g. `el hermano / la hermana`, because predictable feminine person nouns get no card of their own), part of speech, EN translation(s), example sentence ES + EN (with its own audio), the CEFR level, and the topic. As built in 2b: the feminine counterpart is shown for any word with a feminine form, adjectives too (`bueno / buena`), not only nouns; on cards 360 px tall or shorter the back's level and topic chips are hidden (the level chip stays on the front).
- **F3** Grade by swipe (left / right / up), with button fallbacks for accessibility. **Undo** the last grade. Grading works from **either side**: a card can be swiped as soon as its front appears, without flipping, so known cards can be dismissed quickly. Revealing the back is optional (for the translation and example sentence). The grade buttons are therefore visible on the front too. Swiping right or up on the front moves straight to the next card; swiping **left (forgot)** on the front records the grade and then flips the card to show the answer, and the next swipe or tap moves on.
- **F4** FSRS scheduling per (word, direction) card. Every review is logged.
- **F5** Daily session = due reviews first (most overdue first), mixed with N new cards in frequency order (separate per-direction new-card budgets, same number), ending on a "Done for today" screen with a summary.
- **F6** Option to **"I already know this"** on a new card: it is marked as known and pushed far out, which lets non-beginners skip basics quickly.
- **F7** Leech detection: a card forgotten 8+ times is flagged and offered for suspension or review in the word list.

### 2.2 Other study modes (Phase 3)
- **F8** Endless random practice (random, or weighted toward weak cards). As built: "Keep practicing" on the Done screen. Studied words only, ES→EN, drawn at random with weaker words (shorter interval) more often; no setting to choose between the two.
- **F9** Practice by topic and/or CEFR level (filters can be combined). As built: "Practice these words" on the Words page practices whatever its filters show (search and status too), 20 random words at a time, ES→EN only, without suspended words.
- **F10** Typed-answer mode (EN→ES): an on-screen helper row for `á é í ó ú ü ñ`, with accent-tolerant checking (see defaults) and an article check for nouns (`perro` vs `el perro`; configurable). As built: `ñ` is a letter, not an accent (`ano` is wrong for `año`); a missing article passes unless "Require the article" is on, a wrong one never does; another word with the same English (ser/estar) asks for a new try and is not graded. No `¿ ¡` keys, because no word contains them. "Type Spanish in daily review" (off by default) uses it for the daily EN→ES cards.
- **F11** Multiple-choice mode (4 options, distractors from the same POS/topic). As built: ES→EN, in practice only.
- **F12** (Suggestion) Listening mode: audio only, then recall the meaning. As built: swiped like a normal card, in practice only.
- Typed, multiple choice and listening are picked at the top of the practice screen (`?answer=` in the URL), for both topic and endless practice.

### 2.3 Word list
- **F13** Browse every word, with search (accent-insensitive) and filters by CEFR, topic, POS, and status (`new` / `learning` / `known` / `suspended`).
- **F14** Word detail page: all fields, both card states (next due, stability), review history, and a link to the conjugation table for verbs (an irregular-form card links to its verb's table).
- **F15** Manual actions: suspend, reset, mark as known.

### 2.4 Progress (Phase 4)
- **F16** Daily goal (cards/day) with streak counting (one streak freeze per week, optional). As built: default 10 cards, every answered card counts (practice included), and each day is judged by the goal it had, so changing the goal never rewrites the streak. The freeze is automatic, one missed day per Monday–Sunday week, with a setting to turn it off. Shown on Today.
- **F17** Stats: words known per CEFR level, a calendar heatmap, true retention, a 30-day review forecast, and time studied. As built: a Stats tab. True retention = the first review of a card on a day, for cards introduced on an earlier day, last 30 days. Time counts at most 1 minute per card. Everything is computed from the event log; nothing new is stored.
- **F18** Daily reminder push notifications (Phase 7, which needs a backend; iOS requires the installed PWA).

### 2.5 Grammar (Phase 6)
- **F19** Verb search (accent-insensitive, also finds a verb from a conjugated form: `tuve` → `tener`). As built: in the Grammar tab (a fifth tab), also by English meaning; a match on a form says which form it is. Compound forms (`he tenido`) are not searched.
- **F20** Full conjugation tables covering indicative (presente, pretérito perfecto, pretérito indefinido, imperfecto, pluscuamperfecto, futuro, condicional, plus compound tenses), subjunctive (presente, imperfecto -ra/-se, perfecto, pluscuamperfecto), imperative (affirmative/negative), gerund and participle. All persons, including **vosotros**. Irregular forms are highlighted. As built: 918 verbs, 15 tenses. A form is highlighted when it differs from the plain regular pattern, so spelling changes (`toqué`) are too. Left out as literary: the future subjunctive and the *pretérito anterior*. Reflexive verbs show their forms without the pronoun.
- **F21** A short explanation per tense at the top: usage, formation, and 2–3 examples. As built: it opens above each tense in a verb's table, and has its own page under Grammar.
- **F22** Conjugation drills (verb + person + tense → type the form), optionally scheduled with FSRS. As built: rounds of 10, for one tense or all of them, with the 100 most common verbs or one chosen verb. Practice only: nothing is scheduled or logged, so drills don't count toward the daily goal. A missing accent passes with a note, unless it makes another form of the verb (`hablo` for `habló`) or strict accents are on.
- **F23** Grammar topic pages: ser vs estar, por vs para, articles and gender, pronouns (direct/indirect/reflexive), *gustar*-type verbs, preterite vs imperfect, and so on. As built: those six, plus gerund and participle.

### 2.6 Accounts, sync, public launch (Phase 7)
- **F24** Optional account (email magic link and/or Sign in with Apple/Google).
- **F25** Sync of review logs and settings across devices (offline-safe merge; see §5).
- **F26** Landing page with a "Try it" button (guest mode) and attributions/licences.

### 2.7 Later
- **F27** Expressions/idioms as their own card type (`echar de menos`, `vale`, `¡qué guay!`).
- **F28** Variant switch es-ES ↔ Latin American Spanish (vocabulary differences such as `ordenador/computadora` and `coche/carro`, *ustedes* instead of *vosotros*, and a seseo voice).

### 2.8 Settings and data
- **F29** Settings: new/day, max reviews, retention, audio autoplay, daily goal, streak freeze, typed daily review, accent strictness, required article, and theme (light/dark/system).
- **F30** Export/import all progress as a JSON file (the backup before sync exists). A reminder appears if no backup has been made in 14 days (the reminder is built in Phase 4; Phase 2 ships export/import only).

### 2.9 Backlog (ideas, not planned)
- **Icons on cards.** Dropped from the plan on 2026-11-11: they add little and risk cluttering the card. If revisited: commercial-safe sets only (OpenMoji, CC BY-SA 4.0, attribution required; Twemoji, CC BY 4.0; Noto Emoji, Apache 2.0 / OFL), never ARASAAC (non-commercial licence); only concrete nouns and actions would get one, matched by the LLM from OpenMoji's tags with a manual review pass, plus a setting to hide them.
- **Words with several meanings (one card per sense).** Today each lemma gets one card: the most useful learner sense, with secondary meanings either listed in `en` (homonyms get an `enNote`) or left out. Examples:
  - *banco*: bank / bench.
  - *cuarto*: room / quarter / fourth.
  - *mañana*: tomorrow / morning.
  - *tarde*: late / afternoon.
  - *metro*: underground / metre.
  - *frente*: la frente "forehead" / el frente "front" / frente a "facing".
  - *don*: Don / gift.

  Idea: allow several sense cards per lemma, each with its own gloss, part of speech, gender/article and example sentence, using the ID suffix scheme from §5.1 (`banco-n`, `banco-n-2`). Each sense card is scheduled separately. Secondary senses unlock only after the main one is known, so beginners aren't flooded. Needs:
  - a curated list of which lemmas get extra senses;
  - an enrichment pass for them;
  - a word-list/detail view that groups the senses under one word.
- **Help: how swiping works** (after all phases are done; added 2026-11-14). A short intro to the gestures, available from a Help entry and possibly shown once before the first review:
  - **Review:** swipe right = knew it (`Good`), left = forgot (`Again`; the card flips to show the answer), up = too easy (`Easy`); tap to flip; Undo reverts the last grade; the buttons below the card do the same as the swipes.
  - **Skip words I know:** right = I know it (marked known), left = don't know (stays new).
  - Mentions that cards can be graded from the front without flipping (F3).

---

## 3. Non-functional requirements
- **N1 Offline-first:** after the first load the app fully works offline. The data for unlocked words is precached; audio is cached when first played (the whole file is stored with `fetch` + `cache.put` (after checking `content-type: audio/mpeg`) before it plays, because Safari's Range requests return 206 responses the service worker can't cache at runtime), and the next ~50 new cards plus all due cards are prefetched.
- **N2 Mobile UX:** one-thumb use; a card renders in under 100 ms; swipes run at 60 fps; respects iOS safe areas; no zoom on input focus.
- **N3 Installable:** a manifest, icons, splash screens, and an iOS "Add to Home Screen" instruction sheet (iOS has no install prompt).
- **N4 Durability:** call `navigator.storage.persist()`; IndexedDB schema migrations are versioned; export is always available.
- **N5 Performance budget:** initial JS under 200 KB gzipped; word data is split into frequency chunks (1–1k, 1k–2k, …) and loaded lazily.
- **N6 Accessibility:** buttons as an alternative to every swipe, sufficient contrast, `lang="es"` on Spanish text (correct screen-reader pronunciation), reduced-motion support.
- **N7 Licensing compliance:** every data source is tracked in `data/SOURCES.md`, and attributions are shown in-app (see §6.4).
- **N8 Quality:** unit tests for scheduling, answer checking, and data validation; e2e tests at iPhone viewport; CI on every push.

---

## 4. Architecture

```
┌────────────────────────── iPhone (installed PWA) ──────────────────────────┐
│  React UI ── state (Zustand) ── domain logic (scheduler, session, checker) │
│                     │                                                      │
│              Dexie / IndexedDB  ← progress, review logs, settings          │
│                     │                                                      │
│  Service Worker (Workbox): precache app + word chunks, runtime-cache audio │
└─────────────────────┬──────────────────────────────────────────────────────┘
                      │ HTTPS (static)
        ┌─────────────┴─────────────┐
        │ Cloudflare Workers assets │  app bundle + /data/words-*.json
        │ Cloudflare R2 (+ CDN)     │  /audio/<hash>.mp3
        └───────────────────────────┘
   Phase 7 adds: Supabase (auth + Postgres for sync) and a Cloudflare Worker (web push)
```

### 4.1 Tech stack
- **App:** Vite, React 19, TypeScript (strict), Tailwind CSS, React Router, Zustand (UI state), Dexie + `dexie-react-hooks` (persistence), `ts-fsrs` v6 (scheduling, pinned exactly), `vite-plugin-pwa` / Workbox (offline), Motion (formerly Framer Motion) or `@use-gesture/react` (swipe).
- **Pipeline:** Node + TypeScript scripts (`tsx`), `zod` for schema validation, the Azure Speech SDK/REST for TTS, and the R2 upload via the S3-compatible API.
- **Quality:** Vitest, Testing Library, Playwright (WebKit iPhone profile), oxlint (typescript-eslint doesn't support TypeScript 7 yet), Prettier, GitHub Actions.
- **Later:** Supabase (auth + Postgres + RLS), a Cloudflare Worker for Web Push (VAPID).

### 4.2 Repository layout (planned)
```
/                  Vite app (src/, public/, index.html)
  src/
    app/           routes, layout, providers
    features/      review/, practice/, words/, grammar/, stats/, settings/
    domain/        scheduler.ts, session.ts, answerCheck.ts, types.ts
    db/            dexie schema + migrations
    data/          loaders for word chunks
/pipeline          data scripts: fetch → lemmatise → enrich → audio → build
/data
  raw/             downloaded sources (gitignored, except manifest.json)
  interim/         ranked lemmas and irregular-form candidates (generated)
  enrich/          enrichment batch inputs (generated)
  enriched/        reviewed batch JSON (committed)
  review/          spot-check review sheet (generated)
  curated/         hand-curated inputs: irregular-forms, excluded-lemmas,
                   kept-homographs, gender-overrides, no-feminine, force-headwords,
                   ignored-forms, retired, tts-overrides (JSON)
  SOURCES.md       licences and attribution
/docs              design mockups, decisions
PLAN.md
```

---

## 5. Data model

### 5.1 Content (static, versioned, shipped as JSON)
```ts
type CEFR = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
type POS = 'noun' | 'verb' | 'adj' | 'adv' | 'pron' | 'prep' | 'conj' | 'det' | 'interj' | 'num' | 'phrase';

interface Word {
  id: string;              // stable slug, e.g. "perro-n", "banco-n-2"
  lemma: string;           // "perro"
  pos: POS;
  gender?: 'm' | 'f' | 'mf';   // nouns
  article?: 'el' | 'la' | 'los' | 'las';  // incl. "el agua" cases
  forms?: { fem?: string; plural?: string };  // "perra", "perros"
  formOf?: { lemmaIds: string[]; description: string }; // irregular-form cards: "fue" → ["ser-v", "ir-v"], 3sg preterite
  en: string[];            // ["dog"]; first = primary
  enNote?: string;         // disambiguation, e.g. "(financial institution)"
  cefr: CEFR;
  topics: string[];        // from a fixed taxonomy (28 topics)
  freqRank: number;        // 1 = most frequent
  example: { es: string; en: string };
  audio?: { word: string; example: string }; // file names in /audio/: sha256(text, voice, format, override) cut to 16 hex; pipeline:build always sets it
  variant: 'es-ES';
  dataVersion: number;
}
```

### 5.2 Progress (IndexedDB via Dexie)
```ts
interface CardState {           // one per (word, direction); a cache, rebuildable from the event log
  id: string;                   // `${wordId}:${'es-en' | 'en-es'}`
  wordId: string;
  direction: 'es-en' | 'en-es';
  fsrs: FSRSCard;               // the ts-fsrs v6 card (camelCase, real Date fields): due, stability, difficulty, reps, lapses, state (New/Learning/Review/Relearning), lastReview
  suspended: boolean;
  markedKnown: boolean;         // "I already know this" / "mark as known"; cleared by a later 'again'
  leech: boolean;               // fsrs.lapses >= 8
  introducedAt?: string;        // `at` of the first live scheduled review made while the card was in FSRS New state; counts new cards per day
  passedAt?: string;            // `at` of the first live good/easy review or mark-known; passedAt on the ES→EN card unlocks the EN→ES card
}
// Rows are lazy: a CardState row exists only once the card has at least one live event. A word with no row is new.
// Replay derives introducedAt and passedAt. A marked-known card's first real review therefore doesn't count as a new card, and a reset card counts again when next reviewed.
// Word-list status (new / learning / known / suspended) is derived from the fields above (see §1 defaults), not stored.
interface ReviewLog {           // append-only event log; the source of truth for sync and stats
  id: string;                   // uuid
  cardId: string;
  kind: 'review' | 'mark-known' | 'reset' | 'suspend' | 'unsuspend' | 'undo';
  rating?: 'again' | 'good' | 'easy';   // kind = 'review'
  undoes?: string;              // kind = 'undo': id of the event it cancels (F3 undo never deletes an event); an undo carries its target's cardId
  mode: 'daily' | 'endless' | 'topic' | 'typed' | 'mc' | 'listening' | 'placement' | 'manual';  // placement = placement sort; manual = word-list actions
  scheduled: boolean;           // did it update FSRS? True for every Phase 2 event; replay ignores 'review' events with false (Phase 3 free practice)
  retention: number;            // request_retention in effect, so replay reproduces the same due dates
  answerMs: number;
  at: string;                   // ISO timestamp
  deviceId: string;
}
interface Settings {            // Dexie `meta` row `settings`
  newPerDay: number;            // default 10, range 0–50
  maxReviews: number | null;    // default null (unlimited), or 0–9999
  retention: number;            // default 0.90, range 0.80–0.95, two decimals
  autoplay: boolean;            // default true
  typeInReview: boolean;        // default false
  strictAccents: boolean;       // default false
  requireArticle: boolean;      // default false
  goals: { from: string; cards: number }[]; // daily goals by start day; default 10 cards, range 5–200
  streakFreeze: boolean;        // default true
}
// The theme stays in localStorage (`sfc.theme`, read before paint).
```
**Mark known, reset, suspend, unsuspend** are word-level: one event per direction, all with the same `at`. Replay applies mark-known as an Easy review, then pushes `due` to `at` + 180 days (`scheduledDays = 180`), leaving FSRS's memory state untouched.

**Undo** removes the latest live *action*: every live non-undo event that shares the newest `at`. All events of one action carry the same `at`. Undoing an undo is a no-op (there is no redo).

**Replay and the FSRS version:** fuzz is seeded by `cardId + reps`, so replay is deterministic. A different `ts-fsrs` version can change replayed due dates, so the version is pinned exactly and upgrading it needs a migration note.
**Sync strategy (Phase 7):** events are append-only and globally unique. Sync means uploading/downloading events and **replaying FSRS** from them (in `at` order, skipping undone events) to rebuild card state. That gives conflict-free merging across devices with no "last write wins" bugs. Every action that changes a card (not just reviews) must therefore be an event, from Phase 2 onward.

---

## 6. Content pipeline

The pipeline runs locally, and its output is committed so the build is deterministic.

1. **Frequency source:** `hermitdave/FrequencyWords` from OpenSubtitles 2018, which is conversational and fits a speaking focus (licence verified: CC BY-SA 4.0). The cross-check with a written-corpus list is deferred to Phase 5.
2. **Lemmatisation and filtering:** map forms to lemmas using Wiktionary "form-of" data (kaikki.org extract) and/or spaCy `es_core_news`. Drop proper nouns and junk. Keep a curated list of **key irregular forms** (~100–200: `hay`, `fue`, `voy`, `tengo`, `dijo`, …) as `formOf` cards. Rank by summed frequency.
3. **Base lexical data from Wiktionary (kaikki.org):** POS, gender, plural/feminine forms, and verb conjugations (used later for grammar).
4. **LLM enrichment (Claude Code, batches of ~200):** EN translations, disambiguation, CEFR level, topics (from the fixed taxonomy), and one natural es-ES example sentence with its translation. Rules: Spain usage (`vosotros`, `ordenador`, `móvil`, `coche`), sentences of 5–12 words, and a vocabulary level of the sentence ≤ the word's level.
5. **Validation (`pipeline/lib/validate.ts`):** a zod schema, unique IDs, valid topic/CEFR values, an article/gender consistency check, the example must contain the word or a form of it, sentence length limits. Batches that fail are fixed before commit.
6. **Audio (Azure Speech, paid S0 tier, `es-ES-ElviraNeural`):** `pipeline:audio` generates one MP3 (24 kHz mono, 48 kbps) per unique text: the bare lemma (no article) and the example sentence.
   - File name = the first 16 hex characters of sha256(text + voice + format + override). Regeneration is idempotent: only new or changed texts are synthesized, and files nothing references are deleted.
   - Files are committed under `public/audio/` and served with the app (R2 later, see Phase 5).
   - Mispronunciations are fixed with SSML entries in `data/curated/tts-overrides.json`, found with the listening review page (`pipeline:audio-review`: every word of 3 letters or fewer, every word ending in *-ón*, and seeded samples).
   - The paid tier is used because free-tier (F0) output isn't licensed for commercial use. Cost is about $15 per 1M characters: the first chunk was 52k characters (under $1), and 10k words is about 470k.
7. **Build:** emit `words-0001-1000.json`, `words-1001-2000.json`, … plus `index.json` (search index) into `public/data/`.

### 6.1 Scale plan
1,000 (MVP) → 5,000 (Phase 5a) → 10,000 lemmas (Phase 5b). Each step is a pipeline run and a small sample check. Adding words never resets progress, because word IDs are stable. Word IDs are never deleted or renamed: a word that has to go is removed from the build and listed in `data/curated/retired.json` (a retired ID can never come back), and the app must handle card states whose word no longer exists.

### 6.2 Quality control
- The validator checks every word. I spot-check a small random sample of each expansion (since 2026-12-27; the first 1,000 words had a 10% sample plus every A1/A2 word).
- An in-app **"Report a problem"** link on each word's page opens a prefilled GitHub issue with the word ID and example, never the learner's progress. (Built in Phase 5a. The repository is public, so issues replace the exportable local list planned earlier.)

### 6.3 Topic taxonomy
The fixed taxonomy (28 topics) lives in `pipeline/taxonomy.ts`; each word has 1–3 of them.

### 6.4 Licensing (important for going public or paid)
- **Wiktionary/kaikki** data is CC BY-SA. Anything derived from it is **share-alike**: the *word dataset* must stay CC BY-SA (with attribution), while the **app code can remain proprietary**. This is fine for a paid app, but the dataset itself can't be locked down.
- **Frequency list:** FrequencyWords is CC BY-SA 4.0 (verified).
- **Azure TTS output:** generated on the paid S0 tier. Microsoft's Product Terms, as quoted on Microsoft Q&A, allow commercial use of prebuilt neural voice output for paid-tier customers only. Confirm the exact wording before the public launch.
- LLM-generated translations and sentences: no third-party licence issues.
- All of this goes in `data/SOURCES.md` and the in-app "About & credits" screen.

---

## 7. Roadmap

Each phase ends with a deploy to Cloudflare (Workers static assets) and a push to `main`.

**Order since 2026-12-27:** 5a (5,000 words) → 3 → 4 → 6 → 5b (10,000 words) → 7 → 8. The Phase 2 iPhone checks and daily-use week run alongside instead of blocking the next phase.

### Phase 0 — Foundations
- Scaffold Vite + React + TS + Tailwind + PWA; oxlint/Prettier; Vitest + Playwright; GitHub Actions CI; Cloudflare Workers static-assets auto-deploy.
- **Design:** 2–3 visual directions (e.g. clean/minimal, playful, warm Spanish), shown as mockups of the card screen, the word list, and the done screen. I pick one, and it becomes the design tokens. ✅ Chosen on 2026-11-11 after seven rounds: **G · Pizarra viva** (see the visual design spec).
- ✅ Done when an empty shell is installable on the iPhone from the live URL and works offline.

### Phase 1 — Data pipeline v1
Split in two plans (2026-11-11):
- **1a — Word data:** steps 1–5 and 7 of §6 for the **top 1,000 lemmas plus key irregular forms**. ✅ Done when `public/data/words-0001-1000.json` and `index.json` pass validation and I've spot-checked the review sheet.
- **1b — Audio:** step 6 of §6 (Azure TTS, voice chosen from samples), served as static assets with the app; verified with offline playback on the iPhone via the temporary `/audio-check.html` page (airplane mode, after a force-quit). Voice: Elvira, chosen from samples on 2026-11-12. ✅ Done when every word and example in the chunk has audio.

### Phase 2 — MVP: core loop (first real daily use)
Split in three plans (2026-11-12):
- **2a — Core (✅ done):** a UI-free study core on branch `phase-2a-core`: `src/domain/` (types, ids, study day, settings, scheduler, replay, status, session), `src/db/` (Dexie, atomic `appendEvents`, undo, the daily-session query) and the word loader. Dependencies added: `ts-fsrs` 6.0.0 (exact), `dexie`, `fake-indexeddb` (dev). It changes nothing visible except the audio cache header check.
- **2b — Review (✅ done):** card UI (flip, swipe left/right/up, undo, audio with autoplay + replay + slow, example, gender/POS), "I already know this", the placement sort UI, the Today screen with a Done summary, and deleting `public/audio-check.html`.
  - Manual iPhone checks still to do (Playwright's Windows WebKit cannot cover them):
    - offline playback in the installed app after a force-quit;
    - the card flip shows only the front or back (Playwright's Windows WebKit mis-renders it);
    - swipe feel and thresholds;
    - the layout on the SE-size screen with its 20 px top inset.
    - autoplay works on first launch and on a day whose first card is EN→ES.
  - **Known bug, fixed in 2c (on-device check pending), found 2026-11-13 on the iPhone:** in airplane mode, the example-sentence speaker on the back of the card shows "Audio unavailable", while the word's own audio plays fine; online, both work. Check first whether the review screen's prefetch really caches the example clips (it covers only the first 50 queue items), and note that the placement screen prefetches word clips only. Task 9 changed the prefetch so example clips are cached too (see the 2c spec §8). The device check is still pending: review online, check "Audio saved for offline" on Settings, then go to airplane mode and play an example.
- **2c — Word list and settings (✅ done):** word list with search, filters, statuses, leech flag and a detail page; settings; export/import; the iOS install sheet; `storage.persist()`.
  - **2c manual checks on the iPhone (still to do):**
    - share-sheet export to Files. iOS only allows the share sheet within a short window after the tap; if export opens a download preview instead, report it;
    - import from Files;
    - the install banner appears only in Safari, not in the installed app;
    - the storage line ("Storage kept by the browser" or the warning);
    - Save all audio (progress, Cancel, finishing);
    - offline example audio after the prefetch fix: review online, check "Audio saved for offline", then airplane mode;
    - word-list scrolling smoothness.

In the MVP: the F7 leech flag and the placement sort (§8 item 1). Moved out: the F30 backup reminder (Phase 4) and "Report a problem" (Phase 5).

Original scope, now spread over 2a–2c: Dexie schema, FSRS scheduler wrapper, session builder (due + new, sibling burying, EN→ES unlock); card UI; "I already know this"; Done screen; word list; settings and export/import; the iOS install sheet; `storage.persist()`.
- ✅ Done when I can do daily reviews offline on my iPhone for a week without issues.

#### Carried over into Phase 2 (raise these when planning it)
**Audio, verified in production on 2026-11-12:**
- ✅ Done in Phase 2a: a missing `/audio/*.mp3` returns `200 text/html` (Cloudflare's SPA fallback), and the Workbox audio route accepted any 200. `cacheableResponse` in `vite.config.ts` now requires `headers: { 'content-type': 'audio/mpeg' }`.
- ✅ Done in 2b: `cache.add()` stores any 2xx response, including the SPA's HTML fallback for a missing clip. The player must check `content-type: audio/mpeg` before caching, so it uses `fetch` + `cache.put`, not `cache.add()`.
- ✅ Done in 2b: run undo calls one at a time. Overlapping `undoLast` calls target the same action.
- ✅ Done in 2b: serialise grade calls too (a double tap otherwise grades twice): ignore a second grade until the first `gradeCard` resolves.
- ✅ Done in 2c: rebuild the `ActionContext` after `saveSettings` (2b has no settings UI).
- Cloudflare static assets ignore `Range` and always return 200. Playback works only because the service worker answers ranges from its cache. The player must therefore store the whole file first with `fetch`, a `content-type: audio/mpeg` check and `(await caches.open('audio')).put(url, response)` (awaited, so playback doesn't race the cache write), and call `play()` synchronously inside the tap when the clip is cached, catching and showing any rejection. See spec `docs/superpowers/specs/2026-11-12-phase-1b-audio-design.md` §5.1.
- ✅ Done in 2b: deleted `public/audio-check.html`. The audio route and the word-JSON precache stay.
- Manual step, still open: retest offline playback in the **installed** Home Screen app. Phase 1b only tested Safari, and an installed app's storage is separate from Safari's.

**Deferred audio-pipeline minors** (from the Phase 1b review; fix only if wanted):
- ✅ Done in Phase 2a: `public/audio/*.tmp` is now git-ignored.
- The missing-credential message names both env vars, not just the missing one.
- A DNS or network error (e.g. a mistyped region) gives a bare "fetch failed", and the run summary isn't printed on failure.
- Orphans are deleted before generation, and any non-mp3 entry counts as an orphan (a subdirectory would throw).
- Response bodies aren't cancelled before a retry.
- No test pins that `withAudio` and `collectClips` agree for an NFD lemma with an override.
- Voice samples are written without `.tmp`/rename.

**Open word-data decisions from Phase 1a** (deferred at the spot-check, not rejected):
- A `register` field (vulgar/colloquial) for words like *mierda*, *joder*, *puta*, *carajo*.
- 9 duplicate example sentences across cards (tener/tengo, querer/quiero, voy/metro…).
- One card per lemma means *la mañana* / *la tarde* have no noun cards; their adverb cards carry "morning"/"afternoon" (see the §2.9 backlog).
- *vacaciones* (A1) is just outside the top 1,000: a force-headword candidate for the next chunk.
- The stressed-a article rule has no exemption for person nouns (*la árbitra*); fix it before such words enter.
- Fix the short-last-chunk filename before Phase 5's second chunk.

**Before the public launch (Phase 7):** verify the Microsoft Product Terms clause granting paid-tier commercial use of TTS output. It was quoted from Microsoft Q&A; the terms page blocks automated fetches.

### Phase 3 — More study modes
- ✅ Built 2026-12-27: topic/level practice (F9), endless practice (F8), typed answers (F10), multiple choice (F11), listening (F12).

### Phase 4 — Progress and motivation
- ✅ Built 2026-12-27: daily goal, streak, stats dashboard (per-level progress, heatmap, retention, forecast).
- ✅ Built 2026-12-27: backup reminder (F30), on Today, shown when no export has been made in 14 days. Moved here from Phase 2.

### Phase 5 — Content scale-up
- **5a (done 2026-12-27):** 1k → 5k lemmas through the pipeline, with audio, still served as static assets.
- **5b (later):** 5k → 10k lemmas; lazy-loaded chunks; audio moves to R2.
- 5a also adds the "Report a problem" link on each word's page (§6.2). Moved here from Phase 2.
- Cross-check the frequency ranking with a written-corpus list (deferred from §6 step 1).
- Before audio passes ~18,000 files: move it to an R2 bucket on a custom domain (the `r2.dev` URL is rate-limited and not for production) with CORS allowing the app origin.

### Phase 6 — Grammar
- ✅ Built 2026-12-27: all of F19–F23 and the F14 link. `pipeline:verbs` checks every table for consistency (commands, subjunctives, future and conditional must agree with the forms they derive from) and stores only the tenses that differ from the rule-based conjugator the app uses.
- Conjugation data from Wiktionary inflections (validated against a rule-based conjugator to catch errors).
- Verb search (including from conjugated forms), full tables with irregulars highlighted, tense explanations, drills (FSRS optional), and grammar topic pages.

### Phase 7 — Accounts, sync, notifications, public launch
- Supabase auth (magic link + Apple/Google), review-log sync with FSRS replay, a Web Push reminder via a Cloudflare Worker (on iOS this only works for the installed PWA).
- Landing page with "Try it" guest mode, credits and licences, privacy policy.

### Phase 8 — Expressions and variants
- Expression/idiom cards; a Latin American Spanish variant (vocabulary overrides, *ustedes*, a LatAm voice).

---

## 8. Suggestions (included above, highlighted here)
1. **"I already know this"** on new cards, so the top 1,000 doesn't bore you if you aren't a total beginner. A quick **placement sort** (swipe through 100 words: know/don't know) seeds the schedule. It is in the MVP (UI in Phase 2b).
2. **EN→ES unlocked after ES→EN**, plus **sibling burying**, so the two directions don't make each other trivial.
3. **Leech detection** for words that won't stick, which can get a custom mnemonic note. The flag is in the MVP.
4. **Slow audio** on long-press; **listening mode**.
5. **Accent helper row** in typed mode (iOS keyboards make `ñ` and accents slow to type).
6. **Report a problem** per card, feeding the next pipeline pass (Phase 5).
7. **Review logs as the source of truth**, which makes later sync and stats much easier.
8. **Backup reminder** until cloud sync exists, because iOS storage isn't guaranteed (Phase 4; Phase 2 has export/import only).
9. A Spain-specific touch: example sentences use *vosotros* and Peninsular vocabulary, and the voice uses *distinción* (`z`/`c` = θ).

---

## 9. iOS PWA constraints to design around
- **No install prompt.** Show a custom "Share → Add to Home Screen" guide.
- **Storage:** Safari may clear site data for non-installed sites. Installed home-screen apps are more durable but not guaranteed, so request `persist()` and offer export.
- **Audio autoplay** needs a user gesture. The first tap in a session unlocks audio; keep one shared `AudioContext`/`<audio>` element.
- **Cached audio and Range requests:** Safari requests audio with `Range` headers, and a plain cached response fails to play offline. The audio runtime cache needs Workbox's `RangeRequestsPlugin`, and R2 must send CORS headers so cached responses aren't opaque. The audio route (CacheFirst + range requests) and the `/audio-check.html` page land in Phase 1b, where offline playback is tested on a real iPhone. Phase 2 retests it with the real card UI. Store the whole file with `fetch` + `cache.put` (after checking `content-type: audio/mpeg`) before the first play.
- **Web Push** only works when the app is installed to the Home Screen (iOS 16.4+), and it needs a push server.
- **No vibration API** in iOS Safari, so swipe feedback is visual (and audio) only.
- Keep `viewport-fit=cover` + safe-area insets, and 16px+ inputs to avoid zoom on focus.

---

## 10. Risks
| Risk | Mitigation |
|---|---|
| LLM data errors (wrong CEFR/translation) | Schema validation, spot checks, report button, iterative versions |
| Licence surprises when going public | Track every source in `SOURCES.md` from day 1; commercial-safe sources only |
| TTS cost and licence | Paid S0 tier (commercial use for paid-tier output; confirm the Product Terms wording before public launch). Hash-based idempotent generation, so only new or changed texts cost anything |
| iOS storage eviction | `persist()`, backup reminders, sync in Phase 7 |
| Scope creep (it's a big feature list) | One phase at a time, in the order at the top of §7 |

---

## 11. Open questions (non-blocking)
- ~~What's your current Spanish level?~~ Resolved 2026-11-12: the placement sort is in the MVP.
- ~~Your preferred TTS voice?~~ Resolved 2026-11-12: Elvira (`es-ES-ElviraNeural`), one voice for words and examples.
- ~~New-card cadence.~~ Resolved 2026-11-12: a separate budget per direction, same number. (Unlocked EN→ES cards of earlier words used to share the `newPerDay` budget, which gave 10 new ES→EN words on odd days and 0 on even days.)
- **Revisit: the word-list status rule.** Since 2026-11-13 a word's status follows its ES→EN card only (§1). Alternatives considered: "known" only when both directions are known (stricter, but early words would sit in `learning` or `new` for a long time), or two small pills per row, one per direction. Revisit once there's real use data.
- The app name/branding for the public version ("Spanish Flash Cards" for now).
- ~~Do you want CEFR levels and topics visible on the front of the card, or only on the back?~~ Resolved by the visual spec: a level chip on the front.
