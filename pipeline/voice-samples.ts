import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { OUTPUT_FORMAT } from './audio-config.ts';
import { audioFileName, buildSsml, normalizeText } from './lib/audio.ts';
import { runPool, synthesize } from './lib/azure-tts.ts';
import { listenPageHtml } from './lib/listen.ts';
import type { Word } from './schema.ts';

const OUT = '.superpowers/voice-samples';
const VOICES = [
  'es-ES-ElviraNeural',
  'es-ES-AlvaroNeural',
  'es-ES-Ximena:DragonHDLatestNeural',
  'es-ES-Tristan:DragonHDLatestNeural',
  'es-ES-XimenaMultilingualNeural',
];
const WORDS = [
  'a',
  'y',
  'o',
  'de',
  'cerveza',
  'zapato',
  'jamón',
  'camión',
  'jersey',
  'fue',
  'hay',
];
const EXAMPLE_IDS = ['que-conj', 'perro-n', 'corazón-n'];

if (existsSync('.env')) process.loadEnvFile('.env');
const key = process.env.AZURE_SPEECH_KEY;
const region = process.env.AZURE_SPEECH_REGION;
if (!key || !region) {
  console.error(
    'set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env (see .env.example)',
  );
  process.exit(1);
}

const chunk = JSON.parse(
  readFileSync('public/data/words-0001-1000.json', 'utf8'),
) as Word[];
const examples = EXAMPLE_IDS.map((id) => {
  const w = chunk.find((x) => x.id === id);
  if (!w) throw new Error(`sample word ${id} not in the chunk`);
  return w.example.es;
});
const texts = [...WORDS, ...examples].map(normalizeText);

mkdirSync(OUT, { recursive: true });
const file = (text: string, voice: string) =>
  audioFileName(text, { voice, format: OUTPUT_FORMAT });
const jobs = texts.flatMap((text) =>
  VOICES.map((voice) => ({ text, voice, path: `${OUT}/${file(text, voice)}` })),
);
await runPool(
  jobs.filter((j) => !existsSync(j.path)),
  4,
  async (j) => {
    const bytes = await synthesize(buildSsml(j.text, j.voice), {
      key,
      region,
      format: OUTPUT_FORMAT,
    });
    writeFileSync(j.path, bytes);
  },
);

writeFileSync(
  `${OUT}/index.html`,
  listenPageHtml({
    title: 'Voice samples',
    columns: VOICES,
    rows: texts.map((text) => ({
      label: text.includes(' ') ? 'sentence' : 'word',
      text,
      srcs: VOICES.map((v) => file(text, v)),
    })),
    flaggable: false,
  }),
);
console.log(`${jobs.length} samples in ${OUT}/index.html`);
