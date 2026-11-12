# Phase 1b — Audio: design

> Date: 2026-11-12 · Status: approved in conversation, awaiting written-spec review
> Implements: `PLAN.md` §6 step 6 and §7 Phase 1b

## 1. Goal and success criteria

Every word and every example sentence in `public/data/words-0001-1000.json` (1,191 entries) gets an es-ES neural TTS MP3. The files ship as static assets with the app, and playback is proven offline on the iPhone.

Done when:
1. Every word in the chunk has an `audio: { word, example }` field, and both referenced files exist in `public/audio/`.
2. `npm run pipeline:build`, `npm test`, lint, typecheck and e2e pass.
3. The user has listened through the audio review page and signed off (flags resolved or accepted).
4. On the iPhone, the clips on `/audio-check.html` play in airplane mode after a force-quit.

## 2. Decisions

| Topic | Decision |
|---|---|
| TTS provider | Azure Speech, prebuilt neural voice, REST API via `fetch` (no SDK) |
| Tier | **S0 (paid)** from the start. Microsoft Product Terms (as quoted on Microsoft Q&A) grant commercial use of prebuilt neural voice output to paid-tier customers only; F0 output is not safe for the planned public/paid app. Cost for this chunk: about 53k characters, around $1 |
| Voice | One voice for words and examples. Chosen by ear from samples (§4.1); recorded as a single constant |
| Word clip text | The bare `lemma` (`perro`, `comer`, `fue`), with no article and no feminine counterpart |
| Example clip text | `example.es` |
| Output format | `audio-24khz-48kbitrate-mono-mp3` |
| Slow playback | Not generated; Phase 2 uses `playbackRate` |
| Storage | Committed to git under `public/audio/<hash>.mp3` (about 2,400 files, about 25 MB). Moves to R2 in Phase 5 as already planned |
| Generation | Local only (`npm run pipeline:audio`). CI and deploy never call Azure and need no Azure secret |
| Offline verification | A temporary static page `public/audio-check.html`, deleted in Phase 2 |

## 3. Generation pipeline

### 3.1 Configuration
`pipeline/audio-config.ts` holds `VOICE` (e.g. `es-ES-ElviraNeural`), `OUTPUT_FORMAT`, and the audio directory (`public/audio`). Credentials come from `.env` (`AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`), loaded with Node's `process.loadEnvFile()`. `.env.example` is committed with empty values. The existing `.gitignore` already ignores `.env*` and allows `.env.example`.

### 3.2 Pronunciation overrides
`data/curated/tts-overrides.json` is an array of `{ text, ssml, reason }`:
- `text` is the exact clip text it applies to.
- `ssml` is the SSML fragment spoken instead of the escaped text, e.g. `<sub alias="i">y</sub>` or a `<phoneme alphabet="ipa" ph="…">…</phoneme>`.

It starts as `[]` and gets entries only from the listening review. The pipeline fails if two entries share a `text`, or if an override's `text` matches no clip (a stale override).

### 3.3 Hash naming
`audioFileName(text, override?)` returns `sha256(JSON.stringify({ text, voice: VOICE, format: OUTPUT_FORMAT, ssml: override?.ssml ?? null }))`, cut to the first 16 hex characters, plus `.mp3`. Consequences:
- Identical texts share one file: the 9 duplicate example sentences, and homographs with the same lemma.
- Changing the voice, the format or a text's override produces a new file name, so only those clips regenerate.

### 3.4 SSML
`buildSsml(text, override?)` returns:
```xml
<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-ES"><voice name="VOICE">BODY</voice></speak>
```
`BODY` is the override's `ssml` if there is one; otherwise it is `text` with `& < > " '` XML-escaped.

### 3.5 `npm run pipeline:audio`
1. Build the word list with the same `buildWords()` call `pipeline/build.ts` uses (from `data/enrich` + `data/enriched`), so audio can run before build.
2. Collect the unique clip texts (each word's `lemma` and `example.es`). Map each to its file name and look up its override.
3. Plan the run with a pure function `planAudio(clips, existingFiles)`, which returns:
   - `toGenerate`: clips whose file is missing;
   - `orphans`: `.mp3` files in `public/audio/` that no clip references;
   - `chars`: the character total of `toGenerate`.
4. `--dry-run` prints the counts, the characters and an approximate cost, then exits without calling Azure.
5. Otherwise, synthesize `toGenerate`:
   - `POST https://<region>.tts.speech.microsoft.com/cognitiveservices/v1` with headers `Ocp-Apim-Subscription-Key`, `Content-Type: application/ssml+xml`, `X-Microsoft-OutputFormat` and `User-Agent: spanish-flash-cards-pipeline`;
   - concurrency 4;
   - on 429 or 5xx, retry with exponential backoff up to 5 times;
   - any other error stops the run, keeping the files already written.
6. Reject a response that is empty or does not start with an MP3 frame sync or an `ID3` header. Write each file as it arrives, so a crashed run resumes where it stopped.
7. Delete orphans and print their names. Git history keeps them.
8. Print a summary: generated, skipped (already present), deleted.

### 3.6 `pipeline:build` changes
A new pure function `withAudio(words, overrides)` in `pipeline/lib/audio.ts`, called in `pipeline/build.ts` right after `buildWords()`, sets `audio: { word: audioFileName(lemma, …), example: audioFileName(example.es, …) }` on every word. `buildWords()` itself is unchanged. `pipeline/build.ts` adds an error for each referenced file that is missing from `public/audio/`, which fails the build as other validation errors do. The schema's `audio` field stays optional in `WordSchema`, because `buildWords()` output and many test fixtures have no audio. `pipeline:build` guarantees it is present on every shipped word.

New pipeline order: `fetch → rank → irregulars → batches → validate-batch → audio → build → review`.

## 4. Voice choice and listening review

### 4.1 `npm run pipeline:voice-samples`
Synthesizes a fixed sample set in each shortlisted voice into `.superpowers/voice-samples/` (git-ignored) and writes `index.html` there: one row per sample, one play button per voice.
- **Shortlist:**
  - `es-ES-ElviraNeural` and `es-ES-AlvaroNeural`;
  - `es-ES-Ximena:DragonHDLatestNeural` and `es-ES-Tristan:DragonHDLatestNeural`;
  - `es-ES-XimenaMultilingualNeural`.
- **Samples:**
  - words: `a`, `y`, `o`, `de`, `cerveza`, `zapato`, `jamón`, `camión`, `jersey`, `fue`, `hay`;
  - three example sentences taken from the chunk.

If an HD (Dragon) voice is picked, first check the current Azure docs on two points: does it support `<phoneme>`/`<sub>`, and is its output deterministic? If overrides don't work on it, say so before committing to it. Existing files are never regenerated, so the build stays idempotent either way.

### 4.2 `npm run pipeline:audio-review`
Writes `data/review/audio-review-0001-1000.html`: a self-contained page whose rows play `../../public/audio/<file>` when opened locally.

Rows, in this order, with no duplicates:
1. every word clip whose text has 3 or fewer characters (this covers short irregular forms such as `fue`, `voy` and `hay`);
2. every word clip ending in `ón`;
3. every word clip containing `k` or `w`, or starting with `y` followed by a consonant;
4. a seeded 10% sample of the remaining word clips;
5. a seeded 5% sample of the example clips.

That comes to about 310 clips. Longer irregular forms were dropped from the risk rules on 2026-11-12 to shorten the review.

The seed is fixed, as in `pipeline/review.ts`. Each row has a "flag" button that appends the text to a copyable box. Flagged texts become `tts-overrides.json` entries; then re-run `pipeline:audio` and re-listen to the changed rows.

## 5. App: service worker and check page

### 5.1 Why the full-file fetch
Safari requests media with a `Range` header, and runtime caching cannot store the resulting 206 response. Workbox's guide says: *"Caching the media asset as it's streamed at runtime won't work… you should explicitly add it to the cache ahead of time."* Playback pattern, reused in Phase 2:
1. Store the whole file ahead of time with `(await caches.open('audio')).add(url)`. A bare `fetch(url)` is not enough: Workbox stores the runtime-cached response only after returning it, so checking the cache right after the fetch races (seen in e2e, 7 of 8 cached).
2. Play through an `<audio crossorigin="anonymous">` element; Workbox requires `crossorigin` even for same-origin URLs. Call `play()` synchronously inside the tap, before any `await`, when the clip is already cached, because iOS only allows playback inside a user gesture. Catch and show any `play()` rejection.

### 5.2 `vite.config.ts` (stays on `generateSW`)
- `workbox.runtimeCaching` gains one entry for audio:
  - `urlPattern`: same-origin `/audio/*.mp3`;
  - `handler: 'CacheFirst'`, `cacheName: 'audio'`;
  - `cacheableResponse: { statuses: [200] }`, `rangeRequests: true`;
  - no expiration cap yet.
- `workbox.globPatterns` adds `data/*.json`, so the word data is precached (PLAN.md N1). It is about 660 KB uncompressed.
- The MP3s are **not** precached.

### 5.3 `public/audio-check.html`
A standalone static page, unlinked, with `<meta name="robots" content="noindex">`. It is outside the React bundle and precached through the existing `html` glob.
- It loads `/data/words-0001-1000.json` and shows the word clips for `a`, `y`, `corazón`, `perro`, `fue`, `hay` (all in the chunk; `jamón` is not), plus the example clips of `perro` and `fue`.
- Each clip has a play button that uses the §5.1 pattern. A "cache all" button fetches every clip.
- Each row shows whether its URL is in the `audio` cache (`caches.open('audio')`).

### 5.4 iPhone procedure
1. Open `<live URL>/audio-check.html` in **Safari** on the iPhone. The page is unlinked, and a Home Screen app has no address bar and storage separate from Safari. So Safari is the accepted proxy for WebKit's service-worker, Cache and Range behaviour. Phase 2 retests in the installed app with the real card UI.
2. Tap "cache all", then play every clip.
3. Turn on airplane mode.
4. Force-quit the app, reopen the page, and play every clip.

Pass: every clip plays.

### 5.5 Removal
Phase 2 deletes `public/audio-check.html` once the real card UI plays audio. The audio route and the JSON precache stay.

## 6. Documentation changes (same branch)
- **PLAN.md:**
  - §1: the voice decision and the S0 tier;
  - §5.1: the `audio` comment describes the hash, and that `pipeline:build` always sets it;
  - §6 step 6: bare-word text, overrides, listening review, S0;
  - §7 Phase 1b and §9: reconciled, so the iPhone offline check happens in 1b via `/audio-check.html`;
  - N1: fetch the whole file before first play;
  - §10: the TTS licence risk is covered by the paid tier;
  - §11: the voice question is resolved.
- **`data/SOURCES.md`:** a row for Azure TTS output: prebuilt neural voice, generated on the paid S0 tier, commercial use under the Microsoft Product Terms. Verify the Product Terms wording before writing the row.
- **CLAUDE.md:** `public/audio/` is generated (never hand-edit), the new pipeline order and commands, `.env` keys, and the `tts-overrides.json` curated file.
- **`.prettierignore`:** add `public/audio` if Prettier would otherwise touch it. Check whether the generated review HTML needs ignoring too.

## 7. Azure setup (user, once)
1. In the Azure portal, create a **Speech** resource on the **Standard S0** tier in a European region (e.g. West Europe).
2. Add a budget alert on the subscription (e.g. €5).
3. Copy Key 1 and the region into `.env` as `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`.
4. Run `npm run pipeline:audio -- --dry-run` and confirm the counts before the first paid run.

## 8. Testing
Vitest, test-first:
- `audioFileName`: the same input gives the same name. The name changes when the text, voice, format or override changes. The format is 16 hex characters plus `.mp3`.
- `buildSsml`: escapes `& < > " '`, and substitutes the override when given.
- Clip collection: duplicate texts collapse to one clip. A duplicate or stale override is an error.
- `planAudio`: missing files land in `toGenerate`, unreferenced files in `orphans`, and `chars` is correct.
- MP3 sanity check: accepts ID3 or frame sync, and rejects empty input or other bytes (such as an XML error body).
- Build: every word gets `audio`, and a missing file is a build error.
- Audio-review selection: the risk rules, de-duplication, and the deterministic seeded sample.

The Azure `fetch` wrapper has no unit test; the real run proves it.

Playwright (e2e): `/audio-check.html` loads and lists its clips. After "cache all", the clip URLs are in the `audio` cache. Also check that the built `dist/sw.js` contains the `audio` cache name.

## 9. Order of work
1. Pipeline code (§3, §4 scripts) with tests.
2. The user creates the Azure resource (§7). Dry run.
3. Voice samples, and the user picks one. Set `VOICE`.
4. Full generation, then commit the MP3s.
5. Listening review, overrides, re-run. The user signs off.
6. Build fills `audio`. Commit the data.
7. Service worker config and check page (§5), with e2e.
8. Doc updates (§6).
9. Merge and push to `main`, which deploys. **The user confirms the push first.**
10. The iPhone airplane-mode test (§5.4).

## 10. Out of scope
- The deferred word-data items: the `register` field, duplicate examples, mañana/tarde noun cards, vacaciones, the stressed-a person-noun exemption, the short-last-chunk filename.
- R2 hosting, the Phase 2 audio player module, autoplay, slow playback, audio prefetching, and a cache-size cap.
