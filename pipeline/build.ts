import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import type { BatchItem } from './lib/batches.ts';
import { buildWords, checkIdStability, chunkWords } from './lib/build.ts';
import { validateWords } from './lib/validate.ts';
import { EnrichmentSchema } from './schema.ts';

const read = (path: string) =>
  JSON.parse(readFileSync(path, 'utf8')) as unknown;
const files = (dir: string, suffix: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(suffix))
    .sort();
const write = (path: string, data: unknown) =>
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');

const items = files('data/enrich', '.input.json').flatMap(
  (f) => read(`data/enrich/${f}`) as BatchItem[],
);
const errors: string[] = [];
const enrichments = files('data/enriched', '.json').flatMap((f) => {
  const parsed = EnrichmentSchema.array().safeParse(read(`data/enriched/${f}`));
  if (parsed.success) return parsed.data;
  errors.push(
    ...parsed.error.issues.map(
      (i) => `${f}: ${i.path.join('.')}: ${i.message}`,
    ),
  );
  return [];
});

const built = buildWords(items, enrichments);
errors.push(...built.errors);
errors.push(...validateWords(built.words, built.inflectionsById));

const indexPath = 'public/data/index.json';
const hasBaseline = existsSync(indexPath);
const previous = hasBaseline
  ? (read(indexPath) as { id: string }[]).map((e) => e.id)
  : [];
if (!hasBaseline)
  console.log(
    `no previous ${indexPath}: ID stability is checked against retired.json only`,
  );
errors.push(
  ...checkIdStability(
    previous,
    built.words.map((w) => w.id),
    read('data/curated/retired.json') as string[],
  ),
);

if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`build failed: ${errors.length} errors; nothing written`);
  process.exit(1);
}

const chunks = chunkWords(built.words);
const chunkOf = new Map(
  chunks.flatMap((c) => c.words.map((w) => [w.id, c.file])),
);
const unplaced = built.words.filter((w) => !chunkOf.has(w.id));
if (unplaced.length > 0) {
  console.error(
    `words not in any chunk: ${unplaced.map((w) => w.id).join(', ')}`,
  );
  process.exit(1);
}
mkdirSync('public/data', { recursive: true });
for (const c of chunks) write(`public/data/${c.file}`, c.words);
write(
  indexPath,
  built.words.map((w) => ({
    id: w.id,
    lemma: w.lemma,
    en: w.en[0],
    chunk: chunkOf.get(w.id),
  })),
);
console.log(`built ${built.words.length} words in ${chunks.length} chunk(s)`);
