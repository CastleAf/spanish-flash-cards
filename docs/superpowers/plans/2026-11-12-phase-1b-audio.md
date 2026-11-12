# Phase 1b: Audio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every word and example sentence in `public/data/words-0001-1000.json` has an es-ES neural TTS MP3, committed under `public/audio/`. The app serves it offline, and playback is proven offline on the iPhone.

**Architecture:**
1. Pure functions in `pipeline/lib/audio.ts` handle hash naming, SSML, clip collection and run planning. They are unit-tested.
2. `pipeline/lib/azure-tts.ts` is a thin `fetch` client with retry. Thin scripts do the I/O:
   - `pipeline/audio.ts` generates the files;
   - `pipeline/voice-samples.ts` and `pipeline/audio-review.ts` write local listening pages;
   - `pipeline/build.ts` stamps the `audio` field on each word and fails if a referenced file is missing.
3. The app keeps vite-plugin-pwa's `generateSW`. It gains an audio `CacheFirst` route with range-request support, and the word JSON is precached.
4. A temporary static `public/audio-check.html` is used to prove offline playback.

**Tech Stack:** Node 24 (`process.loadEnvFile`, global `fetch`, `node:crypto`), `tsx`, `zod` 4, Vitest, vite-plugin-pwa 2 (Workbox `generateSW`), Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-12-phase-1b-audio-design.md` (read it first). Also see `PLAN.md` §6 step 6, §7 Phase 1b and §9.

**Branch:** `phase-1b-audio` (exists; the spec is committed on it).

## Global Constraints

- **Voice:** one voice for every clip, set as `VOICE` in `pipeline/audio-config.ts`. Until Task 5 it is `es-ES-ElviraNeural`.
- **Output format:** `audio-24khz-48kbitrate-mono-mp3`.
- **Clip texts:** the word clip is the bare `lemma`; the example clip is `example.es`. Both are NFC-normalised and trimmed before hashing or synthesis.
- **File name:** the first 16 hex characters of `sha256(JSON.stringify({ text, voice, format, ssml: override?.ssml ?? null }))`, plus `.mp3`, written to `public/audio/`.
- **SSML:** `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-ES"><voice name="VOICE">BODY</voice></speak>`. `BODY` is the override's `ssml`, or the XML-escaped text (`& < > " '`).
- **Azure:**
  - endpoint `POST https://<region>.tts.speech.microsoft.com/cognitiveservices/v1`;
  - headers `Ocp-Apim-Subscription-Key`, `Content-Type: application/ssml+xml`, `X-Microsoft-OutputFormat`, `User-Agent: spanish-flash-cards-pipeline`;
  - concurrency 4;
  - 429 and 5xx get up to 5 retries with exponential backoff (1 s, 2 s, 4 s, 8 s, 16 s, or `Retry-After` seconds when present);
  - any other status fails immediately.
- **Credentials:** `.env` holds `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`. It is never committed and never printed. Tests never touch the network.
- **Tier:** Azure Speech **S0** (paid). Never F0.
- **Git:** MP3s are committed. `.gitattributes` gains `*.mp3 binary`. Deploying is a push to `main`, which publishes, so **ask the user before pushing**.
- **Phase gate:** no audio player module, autoplay, slow playback, prefetch or R2. Those belong to Phase 2 or Phase 5.

## Review Focus

1. **Interrupted generation run** (Ctrl+C or network drop mid-run): a rerun must resume without keeping a truncated MP3. Files are written as `<name>.mp3.tmp` and then renamed, and `planAudio` lists leftover `.tmp` files as orphans → test in Task 1.
2. **Wrong or expired key** (401/403): the run must stop at once with a clear message, not retry five times per clip → test in Task 2.
3. **Visually identical texts with different Unicode forms** (`corazón` precomposed vs `o` + combining accent): they must become one clip with one file, and overrides must still match → test in Task 1.
4. **`pipeline:build` on a fresh clone or before generation** (no `public/audio/` directory): it must report the missing files as build errors, not crash with ENOENT → test in Task 3.
5. **`pipeline:audio --dry-run` with no `.env`**: it must print the plan without needing credentials, and a real run without credentials must exit with a message naming the missing variable → verification step in Task 2.

---

### Task 1: Audio core library

**Files:**
- Create: `pipeline/audio-config.ts`, `pipeline/lib/audio.ts`, `pipeline/lib/audio.test.ts`, `data/curated/tts-overrides.json` (contents `[]`)
- Modify: `.gitattributes` (add the line `*.mp3 binary`)

**Interfaces:**
- Produces, in `pipeline/audio-config.ts`:
  ```ts
  export const VOICE = 'es-ES-ElviraNeural';
  export const OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';
  export const AUDIO_DIR = 'public/audio';
  export const OVERRIDES_PATH = 'data/curated/tts-overrides.json';
  export const AUDIO_SETTINGS: AudioSettings = { voice: VOICE, format: OUTPUT_FORMAT };
  ```
- Produces, in `pipeline/lib/audio.ts`:
  ```ts
  export const TtsOverrideSchema = z.object({ text: z.string().min(1), ssml: z.string().min(1), reason: z.string().min(1) });
  export type TtsOverride = z.infer<typeof TtsOverrideSchema>;
  export interface AudioSettings { voice: string; format: string }
  export interface Clip { text: string; file: string; ssml: string }
  export function normalizeText(text: string): string;                       // NFC + trim
  export function audioFileName(text: string, s: AudioSettings, override?: TtsOverride): string;
  export function buildSsml(text: string, voice: string, override?: TtsOverride): string;
  export function collectClips(words: Pick<Word, 'lemma' | 'example'>[], overrides: TtsOverride[], s: AudioSettings): { clips: Clip[]; errors: string[] };
  export function planAudio(clips: Clip[], existingFiles: string[]): { toGenerate: Clip[]; orphans: string[]; chars: number };
  export function isMp3(bytes: Uint8Array): boolean;
  export function withAudio<W extends Pick<Word, 'lemma' | 'example'>>(words: W[], overrides: TtsOverride[], s: AudioSettings): (W & { audio: { word: string; example: string } })[];
  export function missingAudio(words: Pick<Word, 'id' | 'audio'>[], existingFiles: Set<string>): string[];
  ```

- [ ] **Step 1: Write the failing tests in `pipeline/lib/audio.test.ts`**

Use `const S = { voice: 'es-ES-ElviraNeural', format: 'audio-24khz-48kbitrate-mono-mp3' }` and a helper `w(lemma, es)` that builds `{ lemma, example: { es, en: 'x' } }`.
  - `audioFileName is 16 hex chars plus .mp3 and stable`: `expect(audioFileName('perro', S)).toMatch(/^[0-9a-f]{16}\.mp3$/)`, and it is equal across two calls.
  - `audioFileName changes with text, voice, format and override`: four `not.toBe` comparisons against `audioFileName('perro', S)`: `'perra'`; `{ ...S, voice: 'es-ES-AlvaroNeural' }`; `{ ...S, format: 'audio-16khz-32kbitrate-mono-mp3' }`; an override `{ text: 'perro', ssml: '<sub alias="pe">perro</sub>', reason: 'r' }`.
  - `buildSsml escapes XML and wraps in the voice`: `buildSsml('Tom & "Ana" <3 l\'eau', 'V')` equals `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-ES"><voice name="V">Tom &amp; &quot;Ana&quot; &lt;3 l&apos;eau</voice></speak>`.
  - `buildSsml uses the override fragment verbatim`: the body is exactly `<sub alias="i">y</sub>` for override `{ text: 'y', ssml: '<sub alias="i">y</sub>', reason: 'r' }`.
  - `collectClips dedupes identical texts`: given `[w('como', 'Yo como pan todos los días.'), w('como', 'Yo como pan todos los días.')]`, it returns 2 clips, not 4.
  - `collectClips treats NFC and NFD forms as one clip`: given `w('corazón', …)` and `w('corazón', …)` with the same example, it returns 2 clips. The word clip's `text` is `'corazón'.normalize('NFC')`.
  - `collectClips reports duplicate and stale overrides`: two overrides with `text: 'y'` → errors contain `duplicate override: y`; an override with `text: 'zzz'` → errors contain `stale override: zzz`.
  - `collectClips applies overrides to file and ssml`: the clip for `'y'` has `file === audioFileName('y', S, ov)` and `ssml` contains `<sub alias="i">y</sub>`.
  - `planAudio splits missing files, orphans and chars`: clips `a.mp3` (text `'ab'`) and `b.mp3` (text `'cde'`), existing `['a.mp3', 'old.mp3', 'b.mp3.tmp']` → `toGenerate` is `[b]`, `orphans` is `['b.mp3.tmp', 'old.mp3']` (sorted), `chars` is 3.
  - `isMp3 accepts ID3 and frame sync, rejects the rest`:
    - true for `[0x49, 0x44, 0x33, …]` and for `[0xff, 0xfb, …]`;
    - false for empty input;
    - false for `new TextEncoder().encode('<?xml')`.
  - `withAudio stamps both file names`: `withAudio([w('perro', 'El perro come.')], [], S)[0].audio` equals `{ word: audioFileName('perro', S), example: audioFileName('El perro come.', S) }`.
  - `missingAudio lists each missing file with the word id`: `missingAudio([{ id: 'perro-n', audio: { word: 'a.mp3', example: 'b.mp3' } }], new Set(['a.mp3']))` equals `['perro-n: missing audio file b.mp3']`. A word with no `audio` gives `'<id>: no audio field'`.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `npx vitest run pipeline/lib/audio.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `pipeline/audio-config.ts` and `pipeline/lib/audio.ts`**

Implement the signatures above:
- Hash with `createHash('sha256')` from `node:crypto`.
- `collectClips` normalises every text, keys clips by the normalised text, and returns them sorted by `file`.
- `planAudio` treats everything in `existingFiles` that isn't a clip's `file` as an orphan, including `.tmp` leftovers.

Create `data/curated/tts-overrides.json` as `[]` and add `*.mp3 binary` to `.gitattributes`.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npx vitest run pipeline/lib/audio.test.ts`
Expected: PASS. Then run `npm run typecheck` and `npm run lint`; both must be clean.

- [ ] **Step 5: Commit**

```bash
git add pipeline/audio-config.ts pipeline/lib/audio.ts pipeline/lib/audio.test.ts data/curated/tts-overrides.json .gitattributes
git commit -m "feat(pipeline): audio naming, SSML, clip collection and run planning"
```

---

### Task 2: Azure client and `pipeline:audio`

**Files:**
- Create: `pipeline/lib/azure-tts.ts`, `pipeline/lib/azure-tts.test.ts`, `pipeline/load-words.ts`, `pipeline/audio.ts`, `.env.example`
- Modify: `pipeline/build.ts` (use `loadWords()`; behaviour unchanged), `package.json` (add the script `"pipeline:audio": "tsx pipeline/audio.ts"`)

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:
  ```ts
  // pipeline/lib/azure-tts.ts
  export interface TtsConfig { key: string; region: string; format: string }
  export interface TtsDeps { fetch: typeof fetch; sleep: (ms: number) => Promise<void> }
  export async function synthesize(ssml: string, cfg: TtsConfig, deps?: Partial<TtsDeps>): Promise<Uint8Array>;
  export async function runPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>): Promise<void>;
  // pipeline/load-words.ts — the file reading build.ts does today (data/enrich/*.input.json + data/enriched/*.json → buildWords)
  export function loadWords(): { words: Word[]; inflectionsById: Record<string, string[]>; errors: string[] };
  export function readOverrides(): TtsOverride[];   // parses OVERRIDES_PATH with TtsOverrideSchema.array()
  ```

- [ ] **Step 1: Write the failing tests in `pipeline/lib/azure-tts.test.ts`**

Use a fake `fetch` that returns queued `Response`s and records calls, and a `sleep` that records delays. `MP3 = new Uint8Array([0x49, 0x44, 0x33, 0])`.
  - `synthesize posts SSML to the regional endpoint`: the URL is `https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1`; the method is `POST`; the headers include `Ocp-Apim-Subscription-Key: k`, `Content-Type: application/ssml+xml`, `X-Microsoft-OutputFormat: <format>` and `User-Agent: spanish-flash-cards-pipeline`; the body is the SSML; the result equals `MP3`.
  - `synthesize retries 429 and 5xx with backoff`: responses `429, 503, 200(MP3)` → resolves, sleeps `[1000, 2000]`.
  - `synthesize honours Retry-After`: a `429` with header `Retry-After: 7` then `200` → sleeps `[7000]`.
  - `synthesize gives up after 5 retries`: six `500`s → rejects with a message containing `500`; 6 fetch calls.
  - `synthesize does not retry auth errors`: `401` → rejects with a message containing `401` and `AZURE_SPEECH_KEY`; 1 fetch call; no sleeps.
  - `synthesize rejects a 200 that is not MP3`: `200` with body `<?xml` → rejects with `not an MP3`.
  - `runPool never exceeds the concurrency`: 10 items and a worker that tracks in-flight count → max in-flight is ≤ 4, and all 10 run.
  - `runPool stops scheduling after the first failure and rethrows`: the worker throws on item 2 (concurrency 1) → rejects; items after 2 never start.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `npx vitest run pipeline/lib/azure-tts.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `pipeline/lib/azure-tts.ts`**

Defaults are `deps.fetch = globalThis.fetch` and `deps.sleep = setTimeout`-based. For a 401 or 403, the error says to check `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`. For other errors it includes the status and up to 200 characters of the response body.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npx vitest run pipeline/lib/azure-tts.test.ts`
Expected: PASS.

- [ ] **Step 5: Extract `pipeline/load-words.ts` and refactor `pipeline/build.ts` to use it**

Move the `items`/`enrichments` reading and the `buildWords()` call out of `build.ts` unchanged. `build.ts` keeps validation, ID stability and writing.

Verify: `npm run pipeline:build` prints `built 1191 words in 1 chunk(s)`, and `git status --short public/data` shows no changes.

- [ ] **Step 6: Implement `pipeline/audio.ts` and `.env.example`**

`.env.example` contains:
```
AZURE_SPEECH_KEY=
AZURE_SPEECH_REGION=
```

The script, in order:
1. If `.env` exists, call `process.loadEnvFile('.env')`.
2. Call `loadWords()` and `readOverrides()`, then `collectClips(words, overrides, AUDIO_SETTINGS)`. Any `errors` from either → print them and exit 1.
3. Create `AUDIO_DIR` if it's missing, list it, and call `planAudio`.
4. Print `clips: N, present: N, to generate: N (C chars, ≈ $X at $15/1M; HD voices cost more), orphans: N`.
5. With `--dry-run`, exit 0 here.
6. If either env var is missing, exit 1 with `set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env (see .env.example)`.
7. Delete orphans and print each name.
8. Run `runPool(toGenerate, 4, …)`. Each clip: `synthesize`, write `<file>.tmp`, `renameSync` to `<file>`, then print progress every 100 files.
9. Print `generated N, skipped N, deleted N`.

- [ ] **Step 7: Verify the dry run without credentials**

Run: `npm run pipeline:audio -- --dry-run` (no `.env` present)
Expected: a line like `clips: ~2370, present: 0, to generate: ~2370 (~53000 chars …)`, exit 0, and no network calls.

Then run `npm run pipeline:audio` (no `.env`).
Expected: exit 1 with the missing-variable message.

- [ ] **Step 8: Run the whole suite and commit**

Run: `npm test && npm run typecheck && npm run lint && npm run format:check`
Expected: all pass.

```bash
git add pipeline/lib/azure-tts.ts pipeline/lib/azure-tts.test.ts pipeline/load-words.ts pipeline/audio.ts pipeline/build.ts .env.example package.json
git commit -m "feat(pipeline): pipeline:audio generates missing clips via Azure TTS"
```

---

### Task 3: Build stamps `audio` and requires the files

**Files:**
- Modify: `pipeline/build.ts`

**Interfaces:**
- Consumes: `withAudio`, `missingAudio`, `AUDIO_DIR`, `AUDIO_SETTINGS`, `readOverrides`.

- [ ] **Step 1: Write the failing test**

In `pipeline/lib/audio.test.ts`, add `missingAudio with an empty set reports every word`: two words with `audio` → 4 errors. This pins the "no `public/audio/` directory" case, because `build.ts` passes an empty set when the directory doesn't exist.

- [ ] **Step 2: Run it**

Run: `npx vitest run pipeline/lib/audio.test.ts`
Expected: PASS already, if Task 1 implemented `missingAudio` per its interface. If it fails, fix `missingAudio`.

- [ ] **Step 3: Wire up `pipeline/build.ts`**

Right after `loadWords()`:
1. Set `const words = withAudio(loaded.words, readOverrides(), AUDIO_SETTINGS)`.
2. Use `words` for `validateWords`, ID stability, chunking and the index.
3. Add `...missingAudio(words, existsSync(AUDIO_DIR) ? new Set(readdirSync(AUDIO_DIR)) : new Set())` to `errors`.

- [ ] **Step 4: Verify that it fails as intended before generation**

Run: `npm run pipeline:build`
Expected: exit 1, `perro-n: missing audio file …` lines, `build failed: ~2382 errors; nothing written`, and `public/data` unchanged.

- [ ] **Step 5: Commit**

```bash
git add pipeline/build.ts pipeline/lib/audio.test.ts
git commit -m "feat(pipeline): build stamps audio file names and fails on missing files"
```

---

### Task 4: Listening pages: voice samples and audio review

**Files:**
- Create: `pipeline/lib/random.ts`, `pipeline/lib/listen.ts`, `pipeline/lib/listen.test.ts`, `pipeline/voice-samples.ts`, `pipeline/audio-review.ts`
- Modify: `pipeline/review.ts` (import `mulberry32` from `lib/random.ts` instead of defining it), `package.json` (scripts `pipeline:voice-samples` and `pipeline:audio-review`)

**Interfaces:**
- Consumes: `audioFileName`, `buildSsml`, `normalizeText`, `synthesize`, `runPool`, `isMp3`, `Word`.
- Produces:
  ```ts
  // pipeline/lib/random.ts
  export function mulberry32(seed: number): () => number;   // moved verbatim from review.ts
  // pipeline/lib/listen.ts
  export interface ListenRow { label: string; text: string; srcs: string[] }
  export function listenPageHtml(opts: { title: string; columns: string[]; rows: ListenRow[]; flaggable: boolean }): string;
  export interface ReviewClip { text: string; file: string; reason: 'short' | 'ends in -ón' | 'k/w/y+consonant' | 'sample' | 'example sample' }
  export function selectAudioReview(words: Word[], rand: () => number): ReviewClip[];
  ```

- [ ] **Step 1: Write the failing tests in `pipeline/lib/listen.test.ts`**

  - `listenPageHtml renders one audio element per src and escapes text`: a row with text `a < b & "c"` and 2 srcs → the HTML contains `a &lt; b &amp; &quot;c&quot;`, contains 2 `<audio controls preload="none" src="` occurrences, and has `<html lang="en">` with `lang="es"` on the text cell.
  - `listenPageHtml adds flag buttons and a copy box only when flaggable`: with `flaggable: true` there is one `<button` per row and one `<textarea`; with `false` there are none.
  - `selectAudioReview applies the risk rules in order without duplicates`, on fixture words:
    - `a` (A1, short);
    - `fue` (`formOf`, short): reason `short`;
    - `estuvo` (`formOf`, 6 letters): no rule, because longer irregular forms are not a risk group;
    - `corazón` (`ends in -ón`);
    - `kilo` (`k/w/y+consonant`);
    - `perro` (no rule).
    With `rand = () => 0` (everything sampled), the result order is `a`, `fue`, `corazón`, `kilo`, then `estuvo` and `perro` as `sample` (in `freqRank` order), then the example clips as `example sample`, de-duplicated by text. No text appears twice.
  - `selectAudioReview samples with the given rand`: with `rand = () => 0.99`, only the rule clips are returned, and `estuvo` is not among them. With `mulberry32(20261112)`, two calls give equal results.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `npx vitest run pipeline/lib/listen.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `random.ts`, `listen.ts` and update `review.ts`**

- Sample rates: 10% of the remaining word clips in `freqRank` order, then 5% of the unique example texts in `freqRank` order, consuming `rand()` once per candidate.
- `k/w/y+consonant` matches `/[kw]/` or `/^y[^aeiouáéíóú]/`.
- Short means `text.length <= 3`.
- The flag button appends the row's text plus a newline to the textarea (inline `<script>`, no dependencies).

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npx vitest run pipeline/lib/listen.test.ts pipeline/lib/review.test.ts`
Expected: PASS, and `npm run pipeline:review` output is unchanged (`git status --short data/review`).

- [ ] **Step 5: Implement `pipeline/voice-samples.ts`**

- Voices:
  - `es-ES-ElviraNeural`, `es-ES-AlvaroNeural`;
  - `es-ES-Ximena:DragonHDLatestNeural`, `es-ES-Tristan:DragonHDLatestNeural`;
  - `es-ES-XimenaMultilingualNeural`.
- Texts:
  - the words `a`, `y`, `o`, `de`, `cerveza`, `zapato`, `jamón`, `camión`, `jersey`, `fue`, `hay`;
  - the `example.es` of `que-conj`, `perro-n` and `corazón-n` from `public/data/words-0001-1000.json`.
- Write each clip to `.superpowers/voice-samples/<audioFileName(text, { voice, format: OUTPUT_FORMAT })>`, skipping existing files.
- Write `.superpowers/voice-samples/index.html` with `listenPageHtml({ columns: voices, flaggable: false })`.
- Load `.env` and handle missing credentials as `pipeline/audio.ts` does.

- [ ] **Step 6: Implement `pipeline/audio-review.ts`**

- Read the built chunks the way `pipeline/review.ts` does, and call `selectAudioReview(words, mulberry32(20261112))`.
- Write `data/review/audio-review-0001-1000.html` with `listenPageHtml({ columns: ['clip'], flaggable: true })`. The srcs are `../../public/audio/<file>`; the label is the reason.
- Print `wrote N clips to the audio review page`.

- [ ] **Step 7: Run the whole suite and commit**

Run: `npm test && npm run typecheck && npm run lint && npm run format:check`
Expected: all pass.

```bash
git add pipeline/lib/random.ts pipeline/lib/listen.ts pipeline/lib/listen.test.ts pipeline/voice-samples.ts pipeline/audio-review.ts pipeline/review.ts package.json
git commit -m "feat(pipeline): voice-samples and audio-review listening pages"
```

---

### Task 5: Azure setup and voice choice (USER GATE)

**Files:**
- Modify: `pipeline/audio-config.ts` (`VOICE`)

- [ ] **Step 1: The user creates the Azure resource**

Give the user spec §7:
1. Create a Speech resource, tier **Standard S0**, in a European region.
2. Add a budget alert of about €5.
3. Put Key 1 and the region in `.env`.

Wait for the user to confirm.

- [ ] **Step 2: Generate the samples**

Run: `npm run pipeline:voice-samples`
Expected: 70 MP3s (14 texts × 5 voices) in `.superpowers/voice-samples/`, plus `index.html`. If an HD voice name is rejected (400), check the current Azure voice list and report it; don't guess a replacement.

- [ ] **Step 3: The user listens and picks a voice**

Give the user the absolute path of `index.html`. If they pick a Dragon HD voice, check the current Azure docs on two points before continuing: does it support `<sub>`/`<phoneme>`, and is its output deterministic? Report what you find; the user confirms or picks again.

- [ ] **Step 4: Set `VOICE` and commit**

Run: `npx vitest run pipeline/lib/audio.test.ts` (the tests pass `S` explicitly, so they are unaffected).

```bash
git add pipeline/audio-config.ts
git commit -m "chore(pipeline): use <voice> for all audio"
```

---

### Task 6: Generate the chunk's audio

**Files:**
- Create: `public/audio/*.mp3` (generated)
- Modify: `public/data/words-0001-1000.json` (generated)

- [ ] **Step 1: Dry run**

Run: `npm run pipeline:audio -- --dry-run`
Expected: about 2,370 clips to generate and about 53k characters. Show the line to the user and wait for an OK before the paid run.

- [ ] **Step 2: Real run**

Run: `npm run pipeline:audio`
Expected: `generated ~2370, skipped 0, deleted 0`. If it stops part-way, rerun; it resumes. Then `npm run pipeline:audio -- --dry-run` shows `to generate: 0`.

- [ ] **Step 3: Build**

Run: `npm run pipeline:build`
Expected: `built 1191 words in 1 chunk(s)`. Every word in `public/data/words-0001-1000.json` has `audio.word` and `audio.example`. `index.json` is unchanged.

- [ ] **Step 4: Commit**

```bash
git add public/audio public/data
git commit -m "data: audio for words-0001-1000 (<voice>)"
```

---

### Task 7: Listening review and pronunciation fixes (USER GATE)

**Files:**
- Modify: `data/curated/tts-overrides.json`, plus the regenerated `public/audio/*.mp3` and `public/data/*.json`
- Create: `data/review/audio-review-0001-1000.html` (generated)

- [ ] **Step 1: Write the review page**

Run: `npm run pipeline:audio-review`
Give the user the absolute path of `data/review/audio-review-0001-1000.html` and the clip count. Wait for their list of flagged texts, or "all good".

- [ ] **Step 2: Turn the flags into overrides**

For each flagged text, add a `{ text, ssml, reason }` entry using `<sub alias="…">` or `<phoneme alphabet="ipa" ph="…">`. Then:
1. Run `npm run pipeline:audio` (only the changed clips regenerate; old files show as orphans and are deleted).
2. Run `npm run pipeline:build`.
3. Run `npm run pipeline:audio-review`.

Ask the user to re-listen to only the changed rows. Repeat until the user signs off.

- [ ] **Step 3: Commit**

```bash
git add data/curated/tts-overrides.json public/audio public/data data/review/audio-review-0001-1000.html
git commit -m "data(curated): TTS pronunciation overrides from the listening review"
```

Skip this commit only if there were no flags. Even then, commit the review page with `git commit -m "data: audio review sheet"`.

---

### Task 8: Offline audio in the app and the check page

**Files:**
- Modify: `vite.config.ts`
- Create: `public/audio-check.html`, `e2e/audio-offline.spec.ts` (the name matches `/offline\.spec/`, so it runs in the `chromium-offline` project)

**Interfaces:**
- The page's markup, which the e2e test relies on:
  - one `<button>` named `Cache all`;
  - one row per clip, containing a `<button>` named `Play <text>` and a `<span data-status>` whose text is `cached` or `not cached`;
  - a `<p id="summary">` reading `<n>/8 cached`.

- [ ] **Step 1: Write the failing e2e test `e2e/audio-offline.spec.ts`**

`'audio clips play from the cache offline, including range requests'`:
1. `page.goto('/audio-check.html')`, then wait for `navigator.serviceWorker.controller !== null`.
2. Expect 8 `Play` buttons. The service worker claims clients on activation, as `offline.spec.ts` relies on.
3. Click `Cache all`, then expect `#summary` to have text `8/8 cached`.
4. `context.setOffline(true)` and reload. Expect the 8 `Play` buttons to be visible again (HTML and word JSON precached).
5. In `page.evaluate`, for the first clip URL: `fetch(url)` is ok with status 200, and `fetch(url, { headers: { Range: 'bytes=0-1' } })` has status 206 and a body of 2 bytes.
6. In Node, `readFileSync('dist/sw.js', 'utf8')` matches `/cacheName:\s*"audio"/` and `/RangeRequestsPlugin/`. Workbox property names survive minification. Skip this assertion when `process.env.E2E_BASE_URL` is set, since there is no local `dist` then.

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx playwright test e2e/audio-offline.spec.ts`
Expected: FAIL (404 for `/audio-check.html`).

- [ ] **Step 3: Update `vite.config.ts`**

In `workbox`:
- add `'data/*.json'` to `globPatterns`;
- add
  ```ts
  runtimeCaching: [{
    urlPattern: /\/audio\/[0-9a-f]{16}\.mp3$/,
    handler: 'CacheFirst',
    options: { cacheName: 'audio', cacheableResponse: { statuses: [200] }, rangeRequests: true },
  }]
  ```

Leave everything else unchanged.

- [ ] **Step 4: Create `public/audio-check.html`**

- Standalone HTML: `<meta name="robots" content="noindex">` and the viewport meta, with no app CSS or JS.
- An inline module script fetches `/data/words-0001-1000.json`. It picks the word clips of `a-prep`, `y-conj`, `corazón-n`, `perro-n`, `fue-form` and `hay-form`, plus the example clips of `perro-n` and `fue-form` (8 clips; label the examples with their sentence). Then it renders the rows.
- `Play <text>`: `await fetch(url)`, refresh the status, then play through one shared `<audio crossorigin="anonymous">` element.
- `Cache all`: `fetch` every clip, then refresh the status.
- The status checks `(await caches.open('audio')).match(url)`.

Run `npm run format`.

- [ ] **Step 5: Run the e2e tests and confirm they pass**

Run: `npm run test:e2e`
Expected: all specs pass, including the existing `offline.spec.ts`, `pwa.spec.ts` and `shell.spec.ts`.

- [ ] **Step 6: Commit**

```bash
git add vite.config.ts public/audio-check.html e2e/audio-offline.spec.ts
git commit -m "feat(pwa): cache audio with range support; precache word data; audio check page"
```

---

### Task 9: Docs

**Files:**
- Modify: `PLAN.md`, `data/SOURCES.md`, `CLAUDE.md`

- [ ] **Step 1: Verify the licence wording before writing it**

Fetch the Microsoft Product Terms (Azure AI Services / Speech, "text to speech" output) and confirm the paid-tier commercial-use clause. Quote it in the SOURCES row. If you can't confirm it, write the row as "per Microsoft Product Terms (paid tier); verify before public launch" and tell the user.

- [ ] **Step 2: Edit `PLAN.md` as listed in spec §6**

- Status line: `Phase 1b in progress · Last updated: <date>`. Task 10 sets it to done.
- §1: the voice row and S0.
- §5.1: the `audio` comment.
- §6 step 6.
- §7 Phase 1b and §9: reconciled.
- N1: the full-file fetch.
- §10 and §11.

- [ ] **Step 3: Edit `data/SOURCES.md`**

Add an Azure Speech TTS row covering the voice name, S0, and commercial use per the Product Terms.

- [ ] **Step 4: Edit `CLAUDE.md`**

- Where things live:
  - `public/audio/` is generated (never hand-edit);
  - `data/curated/tts-overrides.json`;
  - `.env` keys;
  - `public/audio-check.html` is temporary and gets deleted in Phase 2.
- Commands: insert `pipeline:audio` (with `--dry-run`) between validate-batch and build. Add `pipeline:voice-samples` and `pipeline:audio-review`.
- Add one line: after editing `tts-overrides.json`, rerun `pipeline:audio` then `pipeline:build`.

- [ ] **Step 5: Commit**

```bash
git add PLAN.md data/SOURCES.md CLAUDE.md
git commit -m "docs: Phase 1b audio in PLAN, SOURCES and CLAUDE.md"
```

---

### Task 10: Ship and verify on the iPhone (USER GATE)

- [ ] **Step 1: Full local check**

Run: `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build && npm run test:e2e`
Expected: all pass. `dist/audio/` holds the same number of files as `public/audio/`.

- [ ] **Step 2: Ask the user before merging and pushing**

Pushing `main` deploys to production. After a yes:
```bash
git switch main && git merge --ff-only phase-1b-audio && git push origin main
```
Then wait for CI (`gh run watch`) and check that the deploy job succeeded.

- [ ] **Step 3: The user runs the iPhone procedure from spec §5.4**

Give the user `https://spanish-flash-cards.spanish-flash-cards.workers.dev/audio-check.html` and the four steps. It passes when every clip plays in airplane mode after a force-quit. If it fails, use superpowers:systematic-debugging; don't patch blindly.

- [ ] **Step 4: Close the phase**

Set the `PLAN.md` status line to `Phase 1b done` and commit. Ask before pushing that commit too.
