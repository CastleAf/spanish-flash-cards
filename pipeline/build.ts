import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { AUDIO_DIR, AUDIO_SETTINGS } from './audio-config.ts';
import { missingAudio, withAudio } from './lib/audio.ts';
import { checkIdStability, chunkWords } from './lib/build.ts';
import { validateWords } from './lib/validate.ts';
import { loadWords, readOverrides } from './load-words.ts';

const read = (path: string) =>
  JSON.parse(readFileSync(path, 'utf8')) as unknown;
const write = (path: string, data: unknown) =>
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');

const built = loadWords();
const words = withAudio(built.words, readOverrides(), AUDIO_SETTINGS);
const errors: string[] = [...built.errors];
errors.push(...validateWords(words, built.inflectionsById));
errors.push(
  ...missingAudio(
    words,
    existsSync(AUDIO_DIR) ? new Set(readdirSync(AUDIO_DIR)) : new Set(),
  ),
);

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
    words.map((w) => w.id),
    read('data/curated/retired.json') as string[],
  ),
);

if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`build failed: ${errors.length} errors; nothing written`);
  process.exit(1);
}

const chunks = chunkWords(words);
const chunkOf = new Map(
  chunks.flatMap((c) => c.words.map((w) => [w.id, c.file])),
);
const unplaced = words.filter((w) => !chunkOf.has(w.id));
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
  words.map((w) => ({
    id: w.id,
    lemma: w.lemma,
    en: w.en[0],
    chunk: chunkOf.get(w.id),
  })),
);
console.log(`built ${words.length} words in ${chunks.length} chunk(s)`);
