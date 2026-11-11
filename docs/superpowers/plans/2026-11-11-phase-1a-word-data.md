# Phase 1a: Word Data Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A reproducible local pipeline that turns a frequency list and Wiktionary data into the validated first chunk of the app's word data: `public/data/words-0001-1000.json` (top 1,000 lemmas plus key irregular forms) and `public/data/index.json`, without audio.

**Architecture:** TypeScript scripts in `pipeline/`, run with `tsx`. Pure functions live in `pipeline/lib/` and are unit-tested on tiny inline fixtures; thin scripts in `pipeline/` do the I/O.
1. Raw downloads go to the git-ignored `data/raw/`.
2. Ranked lemmas, batch inputs and curated lists are committed under `data/`.
3. The enrichment (translations, CEFR level, topics, example sentence) is written by Claude Code, batch by batch, as JSON under `data/enriched/`.
4. `pipeline:build` merges everything, validates it and writes the chunk. It fails loudly on any rule violation or on a word ID disappearing.

**Tech Stack:** Node 24, `tsx`, `zod` 4, Vitest. No new runtime dependencies in the app bundle.

**Spec:** `PLAN.md` §5.1 (Word schema, with `audio` optional and `formOf.lemmaIds` as an array), §6 steps 1–5 and 7, §6.1–6.4, and §7 Phase 1a. `CLAUDE.md` rules (es-ES, permanent word IDs, licensing). Audio (step 6) is plan 1b.

**Not in this plan:**
- The written-corpus cross-check of the frequency list (§6 step 1). OpenSubtitles alone is enough for the first 1,000 words; revisit in Phase 5.
- Verb conjugation tables (§6 step 3). They're only needed for grammar in Phase 6.

**Branch:** `phase-1a-word-data` from `main`.

## Global Constraints

- **Spain Spanish:** *vosotros*, Peninsular vocabulary (`ordenador`, `móvil`, `coche`). Example sentences are 5–12 words, and their vocabulary is at or below the word's CEFR level.
- **Text normalisation:** lowercase with `toLocaleLowerCase('es')` and **never strip accents** (`que` ≠ `qué`, `el` ≠ `él`, `si` ≠ `sí`).
- **Word IDs** are `<lemma>-<posCode>`, with posCode one of noun `n`, verb `v`, adj `adj`, adv `adv`, pron `pron`, prep `prep`, conj `conj`, det `det`, interj `interj`, num `num`, phrase `phr`. Irregular-form cards are `<form>-form` (`fue-form`).
  - IDs are permanent. A word that must go is listed in `data/curated/retired.json` and is never deleted silently.
- **Kaikki POS mapping:** `noun→noun, verb→verb, adj→adj, adv→adv, pron→pron, prep→prep, conj→conj, det→det, article→det, intj→interj, num→num, phrase→phrase`. Every other POS (`name`, `contraction`, `abbrev`, `character`, `suffix`, `prefix`, `symbol`, `particle`, …) is ignored. Only `lang_code: "es"` entries are used.
- **Licensing:** the dataset in `public/data/` is CC BY-SA 4.0 with attribution. Every source is listed in `data/SOURCES.md`.
- **Determinism:** the same inputs give byte-identical outputs. JSON is written with 2-space indent, arrays sorted by `freqRank` then `id`.
- **Git:** `data/raw/` is git-ignored; everything else under `data/` and `public/data/` is committed. Tests never touch the network or `data/raw/`.
- **`DATA_VERSION = 1`.** `variant` is always `'es-ES'`.

## Review Focus

1. **Accent-only differences** (`que`/`qué`, `el`/`él`, `si`/`sí`) must stay separate words, not merge → Task 1 test.
2. **Ambiguous surface forms:**
   - `fue` (only a form of `ser` and `ir`) splits its count between them.
   - `como` (a headword itself and a form of `comer`) credits only itself.

   → Task 2 test.
3. **Feminine nouns taking `el`** (`el agua`, `el hambre`) validate. `la agua`, and `el` on a feminine noun not starting with a/ha, don't → Task 4 test.
4. **An example using an inflected form** (`perros`, `fue`) validates. An example that doesn't contain the word fails → Task 4 test.
5. **A rerun that drops an existing ID** fails the build unless the ID is in `retired.json` → Task 5 test.

---

### Task 1: Pipeline tooling, downloads and the frequency parser

**Files:**
- Create: `tsconfig.pipeline.json`, `pipeline/lib/frequency.ts`, `pipeline/fetch.ts`, `data/SOURCES.md`
- Test: `pipeline/lib/frequency.test.ts`
- Modify: `package.json` (devDeps `tsx`, `zod`; scripts), `tsconfig.json` (reference), `vite.config.ts` (Vitest `include`), `.gitignore` (`data/raw/`), `CLAUDE.md` (commands)

**Interfaces:**
- Produces: `parseFrequencyList(text: string): { form: string; count: number }[]`. Input lines are `<word> <count>`. Lowercased (es locale), accents kept, tokens not matching `/^[a-záéíóúüñ]+$/` dropped. Duplicate forms after lowercasing are summed. Sorted by count descending, then form.
- Produces: `npm run pipeline:fetch`. It downloads, skipping files that already exist:
  - `https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/es/es_50k.txt` to `data/raw/es_50k.txt`
  - `https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl` to `data/raw/kaikki-es.jsonl` (about 1.1 GB, streamed to disk)

  Then it writes `data/raw/manifest.json` with `{ url, file, bytes, sha256, downloadedAt }` per file.
- Produces: tsx scripts named `pipeline:<step>` in `package.json`, and Vitest `include: ['src/**/*.test.{ts,tsx}', 'pipeline/**/*.test.ts']`.

- [ ] **Step 1: Write the failing test** in `pipeline/lib/frequency.test.ts`:

```ts
test('parses, lowercases, keeps accents and drops junk', () => {
  const text = 'de 900\nQue 500\nqué 300\nél 200\nel 400\n123 50\nabc1 10\nOK 5\n';
  expect(parseFrequencyList(text)).toEqual([
    { form: 'de', count: 900 },
    { form: 'que', count: 500 },
    { form: 'el', count: 400 },
    { form: 'qué', count: 300 },
    { form: 'él', count: 200 },
    { form: 'ok', count: 5 },
  ]);
});
test('sums forms that collide after lowercasing', () => {
  expect(parseFrequencyList('Casa 3\ncasa 4\n')).toEqual([{ form: 'casa', count: 7 }]);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- pipeline/lib/frequency.test.ts`
Expected: FAIL, `./frequency` not found. If Vitest doesn't pick the file up at all, the `include` change comes first.

- [ ] **Step 3: Set up the tooling.**
  - `npm i -D tsx zod`.
  - Create `tsconfig.pipeline.json`: `include: ["pipeline"]`, `strict`, `module`/`moduleResolution: nodenext`, `allowImportingTsExtensions`, `noEmit`, `types: ["node", "vitest/globals"]`. Add it to the root `tsconfig.json` references so `npm run typecheck` covers it.
  - Add the Vitest `include` and the `pipeline:fetch` script, and add `data/raw/` to `.gitignore`.

- [ ] **Step 4: Implement `parseFrequencyList` and `pipeline/fetch.ts`.**

- [ ] **Step 5: Write `data/SOURCES.md`.** List each source with its licence and attribution line:
  - FrequencyWords: OpenSubtitles 2018, CC BY-SA 4.0.
  - Wiktionary via kaikki.org (wiktextract): CC BY-SA 4.0.
  - Manrope (font): SIL OFL 1.1. This closes the deferred minor from the design review.
  - The dataset licence: `public/data/` is CC BY-SA 4.0.

- [ ] **Step 6: Run the checks and download the sources**

Run: `npm test && npm run typecheck && npm run lint && npm run pipeline:fetch`
Expected: all pass. `data/raw/` holds `es_50k.txt` (about 650 KB), `kaikki-es.jsonl` (about 1.1 GB) and `manifest.json`, and `git status` shows none of them.

- [ ] **Step 7: Add the pipeline commands to `CLAUDE.md`, then commit**

```bash
git add tsconfig.json tsconfig.pipeline.json package.json package-lock.json vite.config.ts .gitignore pipeline data/SOURCES.md CLAUDE.md
git commit -m "feat(pipeline): tooling, source downloads and frequency parser"
```

---

### Task 2: Wiktionary lexicon and lemma ranking

**Files:**
- Create: `pipeline/lib/kaikki.ts`, `pipeline/lib/rank.ts`, `pipeline/rank.ts`, `data/interim/ranked.json` (generated, committed)
- Test: `pipeline/lib/kaikki.test.ts`, `pipeline/lib/rank.test.ts`

**Interfaces:**
- Consumes: `parseFrequencyList` (Task 1).
- Produces, in `pipeline/lib/kaikki.ts`:
  - `type POS = 'noun' | 'verb' | 'adj' | 'adv' | 'pron' | 'prep' | 'conj' | 'det' | 'interj' | 'num' | 'phrase'`
  - `KaikkiEntry`: the fields used are `word`, `pos`, `lang_code`, `head_templates[].args`, `forms[{ form, tags }]` and `senses[{ glosses, tags, form_of[{ word }] }]`.
  - `readKaikki(path: string): AsyncIterable<KaikkiEntry>`, which streams with `readline`.
  - `interface Headword { lemma: string; pos: POS[]; gender?: 'm' | 'f' | 'mf'; forms: { plural?: string; fem?: string }; inflections: string[]; glosses: Partial<Record<POS, string[]>> }`
  - `interface Lexicon { headwords: Map<string, Headword>; lemmasOfForm: Map<string, string[]> }`
  - `buildLexicon(entries: Iterable<KaikkiEntry> | AsyncIterable<KaikkiEntry>): Promise<Lexicon>`, with these rules:
    - An entry is a **form entry** when all its senses carry the tag `form-of`. Its `form_of[].word` values are added to `lemmasOfForm[word]`.
    - Any other entry with a mapped POS makes or extends a **headword**. POS are kept in file order and deduplicated. Every `forms[].form` is added to `inflections` (and to `lemmasOfForm`).
    - `forms.plural` is the form tagged exactly `['plural']`, and `forms.fem` the form tagged exactly `['feminine']`.
    - Glosses keep at most 4 per POS, each cut to 120 characters.
    - Nouns get `gender` from `head_templates[0].args['1']`: `m`→`m`, `f`→`f`, `mf` or `mfbysense`→`mf`. Anything else leaves it unset.
- Produces, in `pipeline/lib/rank.ts`:
  - `creditCounts(freq: { form: string; count: number }[], lexicon: Lexicon): Map<string, number>`, with this rule: if the form is itself a headword, the whole count goes to it. Otherwise the count is split evenly among `lemmasOfForm[form]` that are headwords. Forms with neither are dropped.
  - `rankLemmas(credits: Map<string, number>, lexicon: Lexicon, limit: number): RankedLemma[]`, where `RankedLemma = { lemma: string; count: number; rank: number } & Omit<Headword, 'lemma'>`. Sorted by count descending, then lemma; `rank` starts at 1.
- Produces: `npm run pipeline:rank`, which writes `data/interim/ranked.json` (top 1,500 lemmas, as a margin for the 1,000).

- [ ] **Step 1: Write the failing tests.** Use inline fixtures shaped like the real entries:
  - `perro`: a noun with `args {'1':'m'}`, forms `perros`/`plural` and `perra`/`feminine`, sense tag `masculine`; plus an adj entry.
  - `agua`: a noun `f`, plus a verb form entry with `form_of: aguar`.
  - `fue`: a verb form entry with `form_of` both `ir` and `ser`.
  - `ir`, `ser`, `comer`: verb headwords.
  - `como`: an adv headword, plus a verb form entry with `form_of: comer`.
  - `estudiante`: a noun with `args {'1':'mf'}`.
  - `Madrid`: `pos: 'name'`.

```ts
test('builds headwords with POS, gender and forms', async () => {
  const lex = await buildLexicon(FIXTURE);
  expect(lex.headwords.get('perro')).toMatchObject({ pos: ['noun', 'adj'], gender: 'm', forms: { plural: 'perros', fem: 'perra' } });
  expect(lex.headwords.get('agua')).toMatchObject({ pos: ['noun'], gender: 'f' });
  expect(lex.headwords.get('estudiante')?.gender).toBe('mf');
  expect(lex.headwords.has('Madrid')).toBe(false);
  expect(lex.headwords.has('fue')).toBe(false);
  expect(lex.lemmasOfForm.get('fue')).toEqual(['ir', 'ser']);
});
test('a headword keeps its full count; a pure form splits it', async () => {
  const lex = await buildLexicon(FIXTURE);
  const credits = creditCounts([{ form: 'como', count: 100 }, { form: 'fue', count: 50 }, { form: 'agua', count: 10 }, { form: 'xyz', count: 99 }], lex);
  expect(credits.get('como')).toBe(100);
  expect(credits.get('comer') ?? 0).toBe(0);
  expect(credits.get('ser')).toBe(25);
  expect(credits.get('ir')).toBe(25);
  expect(credits.get('agua')).toBe(10);
  expect(credits.has('xyz')).toBe(false);
});
test('rankLemmas sorts by count then lemma and numbers from 1', async () => { /* … expect ranks 1..n */ });
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `npm test -- pipeline/lib`
Expected: FAIL, the modules aren't found.

- [ ] **Step 3: Implement `kaikki.ts`, `rank.ts` and the `pipeline/rank.ts` script.**

- [ ] **Step 4: Run them and confirm they pass**

Run: `npm test -- pipeline/lib`
Expected: PASS.

- [ ] **Step 5: Run the pipeline on the real data**

Run: `npm run pipeline:rank`
Expected: it finishes in a few minutes and writes `data/interim/ranked.json` with 1,500 entries. Spot-check:
- The top 20 include `de`, `que`, `el`, `la`, `ser`, `estar`, `tener`, `ir`.
- No proper nouns.
- `qué` and `que` are both present as separate entries.

If a check fails because of the real data's shape, fix the code (test first) rather than the check, and record the reason as a ruling.

- [ ] **Step 6: Commit**

```bash
git add pipeline/lib/kaikki.ts pipeline/lib/kaikki.test.ts pipeline/lib/rank.ts pipeline/lib/rank.test.ts pipeline/rank.ts data/interim/ranked.json package.json
git commit -m "feat(pipeline): Wiktionary lexicon and frequency-ranked lemmas"
```

---

### Task 3: Key irregular forms

**Files:**
- Create: `pipeline/lib/irregulars.ts`, `pipeline/irregulars.ts`, `data/interim/irregular-candidates.json` (generated), `data/curated/irregular-forms.json` (curated), `data/curated/retired.json` (`[]`)
- Test: `pipeline/lib/irregulars.test.ts`

**Interfaces:**
- Consumes: `Lexicon`, `parseFrequencyList` and `RankedLemma[]` (Tasks 1–2).
- Produces: `irregularCandidates(freq, lexicon, rankedTop: Set<string>, maxSurfaceRank: number): { form: string; count: number; lemmas: string[] }[]`. These are surface forms within the top `maxSurfaceRank` of the frequency list that are **not** headwords, and whose `lemmasOfForm` includes at least one verb headword in `rankedTop`.
- Produces: `type IrregularForm = { form: string; lemmas: string[]; description: string }`, exported from `pipeline/lib/irregulars.ts`, and `data/curated/irregular-forms.json`, an `IrregularForm[]` (for example `{ "form": "fue", "lemmas": ["ser", "ir"], "description": "3rd person singular preterite" }`).

- [ ] **Step 1: Write the failing test**, using the Task 2 fixture plus a frequency list:

```ts
test('candidates are frequent non-headword verb forms of top lemmas', async () => {
  const lex = await buildLexicon(FIXTURE);
  const freq = [{ form: 'fue', count: 50 }, { form: 'como', count: 100 }, { form: 'perros', count: 30 }];
  expect(irregularCandidates(freq, lex, new Set(['ser', 'ir', 'comer', 'perro']), 2000))
    .toEqual([{ form: 'fue', count: 50, lemmas: ['ir', 'ser'] }]);
});
```

`como` is excluded because it's a headword; `perros` because it isn't a verb form.

- [ ] **Step 2: Run it and confirm it fails.** Then **Step 3: implement** `irregulars.ts` and the `pipeline:irregulars` script. The script writes candidates for `maxSurfaceRank = 2000` against the top 1,000 ranked lemmas.

- [ ] **Step 4: Run tests, then generate the candidates**

Run: `npm test -- pipeline/lib && npm run pipeline:irregulars`
Expected: PASS, and `data/interim/irregular-candidates.json` is written.

- [ ] **Step 5: Curate `data/curated/irregular-forms.json`** from the candidates. Keep only forms a learner can't derive from the regular pattern:
  - Stem changes that look unrelated: `voy`, `fui`, `hay`, `sé`.
  - Irregular preterites: `tuve`, `dijo`, `hizo`, `pudo`.
  - Irregular `yo` forms: `tengo`, `hago`, `pongo`, `salgo`, `digo`.
  - Irregular futures/conditionals: `tendré`, `haría`.
  - Irregular participles: `hecho`, `dicho`, `visto`, `puesto`, `vuelto`, `escrito`, `abierto`, `muerto`.

  Leave out regular inflections. The target is 100–200 entries, each with an accurate English `description`.

- [ ] **Step 6: Check the curated list**

Run: `node -e "const a=require('./data/curated/irregular-forms.json');console.log(a.length, new Set(a.map(x=>x.form)).size)"`
Expected: two equal numbers between 100 and 200.

- [ ] **Step 7: Commit**

```bash
git add pipeline/lib/irregulars.ts pipeline/lib/irregulars.test.ts pipeline/irregulars.ts data/interim/irregular-candidates.json data/curated package.json
git commit -m "feat(pipeline): curated key irregular forms"
```

---

### Task 4: Word schema, topic taxonomy and validation rules

**Files:**
- Create: `pipeline/schema.ts`, `pipeline/taxonomy.ts`, `pipeline/lib/validate.ts`
- Test: `pipeline/lib/validate.test.ts`
- Modify: `PLAN.md` §6.3 (replace the draft list with a pointer to `pipeline/taxonomy.ts`)

**Interfaces:**
- Produces, in `pipeline/taxonomy.ts`: `TOPICS`, exactly these 28 IDs, `as const`:

```
greetings-basics, people-family, body-health, food-drink, home, clothes, city-places,
transport-travel, nature-weather, animals, time-dates, numbers, colours-shapes, work-jobs,
school-education, shopping-money, sports-leisure, technology, emotions-character,
communication, society-politics, arts-culture, quantities-measures, daily-routine,
thinking-knowing, movement-position, describing-things, function-words
```

- Produces, in `pipeline/schema.ts`:
  - `DATA_VERSION = 1`
  - `CefrSchema`: `'A1'|'A2'|'B1'|'B2'|'C1'|'C2'`
  - `PosSchema`: the POS union from Task 2
  - `WordSchema`, a zod object matching `PLAN.md` §5.1:
    - `id`, `lemma`, `pos`, `gender?`, `article?` (`el|la|los|las`), `forms?`, `formOf?` (`{ lemmaIds: string[] ≥1; description }`)
    - `en` (≥1 non-empty strings), `enNote?`, `cefr`, `topics` (1–3 of `TOPICS`)
    - `freqRank` (positive int), `example` (`{ es, en }`, non-empty)
    - `audio?`, `variant: 'es-ES'`, `dataVersion: number`
  - `type Word = z.infer<typeof WordSchema>`
  - `EnrichmentSchema`: `{ id, en, enNote?, cefr, topics, example, article?, pos? }`, and `type Enrichment = z.infer<typeof EnrichmentSchema>`
- Produces, in `pipeline/lib/validate.ts`: `validateWords(words: unknown[], inflectionsById: Record<string, string[]>): string[]`. It returns human-readable errors (empty means valid), each prefixed with the word ID:
  1. Schema errors (zod issues flattened).
  2. Duplicate `id`; duplicate `freqRank`.
  3. A noun without `gender`; a noun without `article` unless gender is `mf`.
  4. Article/gender mismatch: `m` takes `el`/`los`; `f` takes `la`/`las`, **or `el` when the lemma matches `/^h?[aá]/`**.
  5. A non-noun with `gender` or `article`.
  6. `example.es` doesn't contain the lemma (or, for `formOf` cards, the form), or any of `inflectionsById[id]`. Matching is whole-word and case-insensitive, with accents respected and `¿¡!?.,;:"«»` stripped.
  7. `example.es` has fewer than 5 or more than 12 words.
  8. A `formOf.lemmaIds` entry that isn't the `id` of another word in the same set.

- [ ] **Step 1: Write the failing tests.** Build one valid `Word` fixture (`perro-n`, example "Mi perro duerme en el sofá.") and one test per rule, mutating a copy:

```ts
test('a valid word passes', () => { expect(validateWords([perro], { 'perro-n': ['perros', 'perra'] })).toEqual([]); });
test('el with a feminine noun starting with stressed a is allowed', () => {
  expect(validateWords([{ ...agua, article: 'el' }], {})).toEqual([]);
  expect(validateWords([{ ...agua, article: 'la' }], {})).toEqual([]);
});
test('el with other feminine nouns is rejected', () => {
  expect(validateWords([{ ...casa, article: 'el' }], {})[0]).toMatch(/^casa-n: article/);
});
test('an inflected form in the example counts', () => {
  expect(validateWords([{ ...perro, example: { es: 'Los perros duermen en el sofá.', en: 'The dogs sleep on the sofa.' } }], { 'perro-n': ['perros'] })).toEqual([]);
});
test('an example without the word is rejected', () => { /* … /does not contain/ */ });
test('qué does not satisfy que', () => { /* lemma 'que', example only has 'qué' → error */ });
// plus: duplicate id, duplicate freqRank, unknown topic, 4 and 13 words, mf noun without article passes, adverb with gender fails,
// formOf pointing at 'ir-v' when no 'ir-v' word exists fails

```

- [ ] **Step 2: Run them and confirm they fail.** Then **Step 3: implement** `taxonomy.ts`, `schema.ts` and `validate.ts`, and update `PLAN.md` §6.3 to say the taxonomy lives in `pipeline/taxonomy.ts` (28 topics).

- [ ] **Step 4: Run them and confirm they pass**

Run: `npm test -- pipeline && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pipeline/schema.ts pipeline/taxonomy.ts pipeline/lib/validate.ts pipeline/lib/validate.test.ts PLAN.md
git commit -m "feat(pipeline): word schema, topic taxonomy and validation rules"
```

---

### Task 5: Batches, build, ID stability and review sheet

**Files:**
- Create: `pipeline/lib/batches.ts`, `pipeline/lib/build.ts`, `pipeline/batches.ts`, `pipeline/build.ts`, `pipeline/validate-batch.ts`, `pipeline/review.ts`, `pipeline/enrich-prompt.md`
- Test: `pipeline/lib/batches.test.ts`, `pipeline/lib/build.test.ts`

**Interfaces:**
- Consumes: `RankedLemma[]` (Task 2), the curated irregular forms (Task 3), and `WordSchema`, `EnrichmentSchema` and `validateWords` (Task 4).
- Produces: `makeBatchItems(ranked: RankedLemma[], irregulars: IrregularForm[], lemmaCount: number): BatchItem[]`, where:
  - `BatchItem = { id; lemma; posCandidates: POS[]; gender?; forms?; glosses; count; inflections: string[]; formOf?: { lemmaIds: string[]; description } }`
  - Lemma items cover the top `lemmaCount` ranked lemmas. Their `id` uses `posCandidates[0]`; the enrichment may override `pos`, and the build recomputes the ID from the final POS.
  - Irregular items take `count` from the frequency list and `lemmaIds` from `<lemma>-v`.
- Produces: `splitBatches(items: BatchItem[], size = 200): BatchItem[][]`, kept in rank order.
- Produces: `buildWords(items: BatchItem[], enrichments: Enrichment[]): { words: Word[]; inflectionsById: Record<string, string[]> }`, with these rules:
  - Merge by `id`. An item with no enrichment is an error, listed rather than thrown.
  - Final `pos` is `enrichment.pos ?? posCandidates[0]`. `gender` and `article` apply to nouns only. `forms` comes from the item.
  - `freqRank`: all words sorted by `count` descending, then `id`, numbered from 1.
- Produces: `chunkWords(words: Word[], lemmasPerChunk = 1000): { file: string; words: Word[] }[]`. Each chunk holds the next `lemmasPerChunk` non-`formOf` words in `freqRank` order, **plus every `formOf` word whose `lemmaIds` all fall in that chunk or an earlier one**. Chunks are named `words-0001-1000.json`, `words-1001-2000.json`, and so on, and keep `freqRank` order inside. Since this plan's irregular forms are all forms of top-1,000 lemmas, it produces exactly one chunk.
- Produces: `checkIdStability(previousIds: string[], currentIds: string[], retired: string[]): string[]`, which returns errors for each previous ID that is neither current nor retired.
- Produces the commands:
  - `npm run pipeline:batches`: writes `data/enrich/batch-NNN.input.json` (with `NNN` from `001`).
  - `npm run pipeline:validate-batch -- <NNN>`: merges and validates one batch, and prints its errors. It ignores rule 8 (`formOf` targets), because a form's lemma may sit in another batch; `pipeline:build` checks rule 8 across everything.
  - `npm run pipeline:build`: everything, then writes `public/data/words-0001-1000.json` and `public/data/index.json` (`[{ id, lemma, en, chunk }]`, with `en` the first translation). It fails with a non-zero exit, before writing anything, on any validation or stability error.
  - `npm run pipeline:review`: writes `data/review/review-0001-1000.md`, a Markdown table of every A1/A2 word plus a seeded-random 10% of the rest. The seed is fixed, so the output is deterministic.
- Produces `pipeline/enrich-prompt.md`: the brief Claude Code follows to turn one `batch-NNN.input.json` into `data/enriched/batch-NNN.json`. It contains:
  - The `EnrichmentSchema` shape.
  - The `TOPICS` list.
  - The Global Constraints' Spain-usage and sentence rules.
  - CEFR guidance: A1 is the core survival vocabulary, and so on.
  - `enNote`: only to tell homonyms apart.
  - Nouns must carry `article`.
  - Irregular-form cards: the `en` gloss matches the form ("was; went" for `fue`), and the example uses the form.

- [ ] **Step 1: Write the failing tests** in `batches.test.ts` and `build.test.ts`:

```ts
test('freqRank orders by count then id; formOf words rank by their own count', () => { /* 3 lemmas + 1 formOf → ranks 1..4 */ });
test('a chunk holds N lemmas plus the formOf words of those lemmas', () => {
  // 3 lemmas a-v (rank 1), b-n (2), c-v (4) + formOf x-form (rank 3, lemmaIds ['c-v']), lemmasPerChunk = 2
  // → chunk 1: ['a-v', 'b-n'], chunk 2: ['x-form', 'c-v'] (x-form follows its lemma's chunk, not its own rank)
});
test('the enrichment can override pos, and the id follows it', () => { /* posCandidates ['noun','adj'], enrichment pos 'adj' → id 'perro-adj' */ });
test('a missing enrichment is reported, not thrown', () => { /* … */ });
test('a dropped id fails unless retired', () => {
  expect(checkIdStability(['a-n', 'b-v'], ['a-n'], [])).toEqual(['b-v: missing from the new build and not in data/curated/retired.json']);
  expect(checkIdStability(['a-n', 'b-v'], ['a-n'], ['b-v'])).toEqual([]);
});
test('splitBatches keeps rank order in batches of 200', () => { /* 450 items → [200, 200, 50] */ });
```

- [ ] **Step 2: Run them and confirm they fail.** Then **Step 3: implement** the lib functions, the five scripts and `enrich-prompt.md`.

- [ ] **Step 4: Run tests, then generate the batches**

Run: `npm test -- pipeline && npm run typecheck && npm run lint && npm run pipeline:batches`
Expected: tests PASS. Between 6 and 7 batch input files are written (about 1,000 lemmas plus 100–200 irregular forms, in batches of 200).

- [ ] **Step 5: Commit**

```bash
git add pipeline data/enrich package.json
git commit -m "feat(pipeline): batches, build, id stability and review sheet"
```

---

### Task 6: Enrich the first chunk and build it

**Files:**
- Create: `data/enriched/batch-001.json` … `batch-NNN.json`, `public/data/words-0001-1000.json`, `public/data/index.json`, `data/review/review-0001-1000.md`

**Interfaces:**
- Consumes: `pipeline/enrich-prompt.md`, the batch inputs, and `pipeline:validate-batch`, `pipeline:build` and `pipeline:review` (Task 5).

This task is content work: the executing agent itself writes the enrichment. It's the token-heavy part of the plan.

- [ ] **Step 1: For each batch, in order:**
  1. Read `pipeline/enrich-prompt.md` and `data/enrich/batch-NNN.input.json`.
  2. Write `data/enriched/batch-NNN.json`.
  3. Run `npm run pipeline:validate-batch -- NNN`. Expected: `0 errors`. Fix the enrichment, never the rules, until it passes.
  4. Commit each batch on its own (`git commit -m "data: enrich batch NNN"`), so a failure partway through loses at most one batch.

- [ ] **Step 2: Build the chunk**

Run: `npm run pipeline:build`
Expected: exit 0. `public/data/words-0001-1000.json` is the only chunk and contains exactly 1,000 lemma words plus every curated irregular form, and `index.json` has one row per word.

- [ ] **Step 3: Generate the review sheet**

Run: `npm run pipeline:review`
Expected: `data/review/review-0001-1000.md` exists with a row per sampled word.

- [ ] **Step 4: Run the full suite and commit**

Run: `npm test && npm run typecheck && npm run lint && npm run format:check && npm run build`
Expected: all pass. The app build still works, with `public/data` copied into `dist/data`.

```bash
git add data/enriched public/data data/review
git commit -m "data: first chunk words-0001-1000 (1,000 lemmas + key irregular forms)"
```

- [ ] **Step 5: Hand over for the spot-check.** This is the Phase 1a done criterion in `PLAN.md` §7. Ask the user to skim `data/review/review-0001-1000.md`. Anything they flag is fixed in the relevant `data/enriched/batch-NNN.json`, then rebuilt and recommitted, before the branch is finished.
