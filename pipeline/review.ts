import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { mulberry32 } from './lib/random.ts';
import { reviewTable } from './lib/review.ts';
import type { Word } from './schema.ts';

const rand = mulberry32(20261111);
const words = readdirSync('public/data')
  .filter((f) => /^words-.*\.json$/.test(f))
  .sort()
  .flatMap(
    (f) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8')) as Word[],
  )
  .sort((a, b) => a.freqRank - b.freqRank);

const picked = words.filter(() => rand() < 0.01);
const md = [
  '# Review sheet',
  '',
  'A seeded 1% sample of all words.',
  '',
  ...reviewTable(picked),
  '',
].join('\n');
mkdirSync('data/review', { recursive: true });
writeFileSync('data/review/review.md', md);
console.log(`wrote ${picked.length} of ${words.length} words to review sheet`);
