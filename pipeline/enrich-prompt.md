# Enrichment brief

You turn one `data/enrich/batch-NNN.input.json` into `data/enriched/batch-NNN.json` (same `NNN`). The output is a JSON array with exactly one object per input item, in the same order. Write only that file.

## Input

Each input item looks like:

```json
{
  "id": "casa-n",
  "lemma": "casa",
  "posCandidates": ["noun"],
  "gender": "f",
  "forms": { "plural": "casas" },
  "glosses": { "noun": ["house", "home"] },
  "count": 123456,
  "inflections": ["casas"],
  "formOf": { "lemmaIds": ["ir-v", "ser-v"], "description": "3rd person singular preterite" }
}
```

`glosses` are raw Wiktionary glosses: hints, not answers. Write natural, concise learner translations. `formOf` appears only on irregular-form cards.

## Output shape (one object per item)

```json
{
  "id": "casa-n",
  "en": ["house", "home"],
  "enNote": "optional",
  "cefr": "A1",
  "topics": ["home"],
  "example": { "es": "Mi casa está cerca del parque.", "en": "My house is near the park." },
  "article": "la",
  "pos": "noun"
}
```

- `id`: copy the input `id` exactly, even when you set a different `pos`.
- `en`: 1 to 3 short English translations, most useful first. No explanations inside them.
- `enNote`: omit unless needed. Use it ONLY to tell homonyms apart (for example `"(of a person)"` vs `"(of time)"`). Never use it for usage notes or grammar.
- `cefr`: one of `A1 A2 B1 B2 C1 C2`. A1 is the core survival vocabulary (greetings, family, numbers, basic verbs such as ser/estar/tener/ir, everyday objects). A2 is common everyday vocabulary. B1/B2 is general-purpose vocabulary for independent users. C1/C2 is rare, abstract or literary. Judge by how early a learner needs the word, not by raw frequency alone.
- `topics`: 1 to 3 values from the list below, nothing else.
- `example`: `es` is one natural Spain-Spanish sentence of 5 to 12 words that contains the word (or one of its inflections), and `en` is its translation. Use only vocabulary at or below the word's CEFR level. Count words after dropping punctuation. Use the target word in the sense of the first entry of `en`.
- `article`: required for nouns, omit for everything else. `el`/`la` for singular nouns, `los`/`las` for plural-only nouns. Feminine nouns beginning with a stressed `a` or `ha` take `el` (`el agua`, `el hacha`, `el alma`). For nouns with gender `mf` (`el/la estudiante`) the article is optional, so omit it.
- `pos`: omit unless the first entry of `posCandidates` is wrong for the word's main use. Then set the correct one of `noun verb adj adv pron prep conj det interj num phrase`; the build recomputes the word id from it. `gender` comes from the input, so only set `pos: "noun"` when it really is a noun with a gender in the input. Do not paper over a mismatch: if a lemma referenced by a `formOf` entry would no longer be a verb, flag it in your final message.

## Spain Spanish and sentence rules

- Peninsular Spanish: `vosotros` forms are normal, and the vocabulary is `ordenador`, `móvil`, `coche`, `zumo`, `piso`, `patata`, `conducir`, not Latin American variants. Do not use `ustedes` as a stand-in for `vosotros`.
- Keep accents exactly: `que` is not `qué`, `el` is not `él`, `si` is not `sí`.
- Sentences are natural, self-contained and neutral in tone, 5 to 12 words, no proper-noun trivia, no vocabulary above the word's CEFR level.
- The word must appear in the sentence, either as the lemma or as one of the listed `inflections`.

## Irregular-form cards (`id` ending in `-form`, input has `formOf`)

These teach an inflected form on its own (for example `fue`).
- `en` glosses the FORM, not the infinitive: `["was", "went"]` for `fue`, `["I am"]` for `soy`.
- The example must contain exactly that form (it is checked against `inflections`).
- Do not set `pos` or `article`. Pick `cefr` by when a learner meets the form (very common forms of ser/estar/ir/tener/haber are A1).

## Topics

`greetings-basics`, `people-family`, `body-health`, `food-drink`, `home`, `clothes`, `city-places`, `transport-travel`, `nature-weather`, `animals`, `time-dates`, `numbers`, `colours-shapes`, `work-jobs`, `school-education`, `shopping-money`, `sports-leisure`, `technology`, `emotions-character`, `communication`, `society-politics`, `arts-culture`, `quantities-measures`, `daily-routine`, `thinking-knowing`, `movement-position`, `describing-things`, `function-words`.

Use `function-words` for prepositions, conjunctions, articles, pronouns and similar grammar words.

## Validate

Run `npm run pipeline:validate-batch -- NNN` and fix the enrichment until it reports 0 errors. Checks include: every item has exactly one enrichment, noun gender/article agreement, the example contains the word or a listed form, and 5 to 12 words in the example.
