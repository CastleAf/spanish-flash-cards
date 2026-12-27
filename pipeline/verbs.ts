import { writeFileSync } from 'node:fs';
import type { VerbTable } from '../src/domain/conjugation.ts';
import { readKaikki } from './lib/kaikki.ts';
import { irregularParts, readVerb } from './lib/verbs.ts';
import { loadWords } from './load-words.ts';

// The first table of this verb belongs to a rare sense ("to bring down"): skip it.
const SKIP_FIRST = ['aterrar'];
// A verb form that has its own word card but no table.
const NOT_INFINITIVES = ['había'];

const wanted = new Set(
  loadWords()
    .words.filter((w) => w.pos === 'verb' && !w.formOf)
    .map((w) => w.lemma)
    .filter((l) => !NOT_INFINITIVES.includes(l)),
);
const skip = new Set(SKIP_FIRST);
const errors: string[] = [];
const verbs = new Map<string, Partial<VerbTable>>();
for await (const entry of readKaikki('data/raw/kaikki-es.jsonl', (line) =>
  line.includes('"es-conj"'),
)) {
  if (entry.pos !== 'verb' || !wanted.has(entry.word)) continue;
  const lemma = entry.word.replace(/se$/, '');
  if (verbs.has(lemma)) continue;
  const { table, errors: found } = readVerb(entry);
  if (!table) continue; // another entry of the same verb may have it
  if (skip.delete(entry.word)) continue;
  errors.push(...found);
  // Its commands (he, habed) are no longer used.
  if (lemma === 'haber') table.imperative = table.imperative.map(() => '');
  verbs.set(lemma, irregularParts(lemma, table));
}
for (const word of wanted)
  if (!verbs.has(word.replace(/se$/, '')))
    errors.push(`${word}: no conjugation table`);

if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`verbs failed: ${errors.length} errors; nothing written`);
  process.exit(1);
}
const lines = [...verbs]
  .sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([lemma, parts]) => `${JSON.stringify(lemma)}:${JSON.stringify(parts)}`);
writeFileSync('public/data/verbs.json', `{\n${lines.join(',\n')}\n}\n`);
console.log(`wrote ${verbs.size} verbs to public/data/verbs.json`);
