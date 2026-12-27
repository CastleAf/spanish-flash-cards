import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { makeBatchItems, splitBatches } from './lib/batches.ts';
import type { IrregularCandidate, IrregularForm } from './lib/irregulars.ts';
import type { RankedLemma } from './lib/rank.ts';

const LEMMA_COUNT = 5000;
// Batches 001-006 (the first 1,000 lemmas, then the irregular forms) are already enriched, so later lemmas go after them.
const FIRST_LEMMAS = 1000;
const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;

const ranked = read<RankedLemma[]>('data/interim/ranked.json');
const curated = read<IrregularForm[]>('data/curated/irregular-forms.json');
const candidates = read<IrregularCandidate[]>(
  'data/interim/irregular-candidates.json',
);

// Only `count` comes from the candidates; their `lemmas` carry homograph noise.
const countOf = new Map(candidates.map((c) => [c.form, c.count]));
const missing = curated.filter((f) => !countOf.has(f.form)).map((f) => f.form);
if (missing.length > 0) {
  console.error(
    `curated irregular forms missing from irregular-candidates.json: ${missing.join(', ')}`,
  );
  process.exit(1);
}
const irregulars = curated.map((f) => ({ ...f, count: countOf.get(f.form)! }));

const excluded = read<{ lemma: string; reason: string }[]>(
  'data/curated/excluded-lemmas.json',
).map((e) => e.lemma);
const kept = read<{ lemma: string; reason: string }[]>(
  'data/curated/kept-homographs.json',
).map((e) => e.lemma);
const genderOverrides = read<
  { lemma: string; gender: 'm' | 'f' | 'mf'; reason: string }[]
>('data/curated/gender-overrides.json');
const noFeminine = read<{ lemma: string; reason: string }[]>(
  'data/curated/no-feminine.json',
).map((e) => e.lemma);
const items = makeBatchItems(
  ranked,
  irregulars,
  LEMMA_COUNT,
  excluded,
  kept,
  genderOverrides,
  noFeminine,
);
const clash = curated.filter((f) => f.lemmas.some((l) => excluded.includes(l)));
if (clash.length > 0) {
  console.error(
    `irregular forms pointing at excluded lemmas: ${clash.map((f) => f.form).join(', ')}`,
  );
  process.exit(1);
}
mkdirSync('data/enrich', { recursive: true });
const lemmas = items.filter((i) => !i.formOf);
const forms = items.filter((i) => i.formOf);
const batches = [
  ...splitBatches([...lemmas.slice(0, FIRST_LEMMAS), ...forms]),
  ...splitBatches(lemmas.slice(FIRST_LEMMAS)),
];
batches.forEach((batch, i) => {
  const name = String(i + 1).padStart(3, '0');
  writeFileSync(
    `data/enrich/batch-${name}.input.json`,
    JSON.stringify(batch, null, 2) + '\n',
  );
});
console.log(`wrote ${batches.length} batches, ${items.length} items`);
