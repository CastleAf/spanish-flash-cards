import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { listenPageHtml, selectAudioReview } from './lib/listen.ts';
import { mulberry32 } from './lib/random.ts';
import type { Word } from './schema.ts';

const words = readdirSync('public/data')
  .filter((f) => /^words-.*\.json$/.test(f))
  .sort()
  .flatMap(
    (f) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8')) as Word[],
  );

const clips = selectAudioReview(words, mulberry32(20261112));
mkdirSync('data/review', { recursive: true });
writeFileSync(
  'data/review/audio-review-0001-1000.html',
  listenPageHtml({
    title: 'Audio review (words-0001-1000)',
    columns: ['clip'],
    rows: clips.map((c) => ({
      label: c.reason,
      text: c.text,
      srcs: [`../../public/audio/${c.file}`],
    })),
    flaggable: true,
  }),
);
console.log(`wrote ${clips.length} clips to the audio review page`);
