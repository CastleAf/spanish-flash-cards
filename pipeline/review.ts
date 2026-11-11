import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import type { Word } from './schema.ts';

/** Deterministic PRNG so the review sample never changes between runs. */
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261111);
const words = readdirSync('public/data')
  .filter((f) => /^words-.*\.json$/.test(f))
  .sort()
  .flatMap(
    (f) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8')) as Word[],
  )
  .sort((a, b) => a.freqRank - b.freqRank);

const picked = words.filter(
  (w) => w.cefr === 'A1' || w.cefr === 'A2' || rand() < 0.1,
);
const cell = (s: string) => s.replaceAll('|', '\\|');
const rows = picked.map(
  (w) =>
    `| ${w.freqRank} | ${cell(w.id)} | ${cell(w.en.join('; '))} | ${w.cefr} | ${w.topics.join(', ')} | ${cell(w.example.es)} | ${cell(w.example.en)} |`,
);
const md = [
  '# Review sheet (words-0001-1000)',
  '',
  'Every A1/A2 word plus a seeded 10% sample of the rest.',
  '',
  '| Rank | Id | EN | CEFR | Topics | Example (ES) | Example (EN) |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...rows,
  '',
].join('\n');
mkdirSync('data/review', { recursive: true });
writeFileSync('data/review/review-0001-1000.md', md);
console.log(`wrote ${picked.length} of ${words.length} words to review sheet`);
