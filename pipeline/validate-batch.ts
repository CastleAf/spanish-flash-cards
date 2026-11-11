import { readFileSync } from 'node:fs';
import type { BatchItem } from './lib/batches.ts';
import { buildWords } from './lib/build.ts';
import { validateWords } from './lib/validate.ts';
import { EnrichmentSchema } from './schema.ts';

const arg = process.argv[2];
if (!arg || !/^\d+$/.test(arg)) {
  console.error('usage: npm run pipeline:validate-batch -- <NNN>');
  process.exit(1);
}
const name = arg.padStart(3, '0');
const read = (path: string) =>
  JSON.parse(readFileSync(path, 'utf8')) as unknown;

const items = read(`data/enrich/batch-${name}.input.json`) as BatchItem[];
const raw = read(`data/enriched/batch-${name}.json`);
const parsed = EnrichmentSchema.array().safeParse(raw);
if (!parsed.success) {
  console.error(
    parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('\n'),
  );
  process.exit(1);
}

const { words, inflectionsById, errors } = buildWords(items, parsed.data);
errors.push(
  ...validateWords(words, inflectionsById, { checkFormOfTargets: false }),
);
if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`batch ${name}: ${errors.length} errors`);
  process.exit(1);
}
console.log(`batch ${name}: ${words.length} words, 0 errors`);
