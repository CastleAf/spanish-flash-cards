import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { AUDIO_DIR, AUDIO_SETTINGS } from './audio-config.ts';
import { collectClips, planAudio } from './lib/audio.ts';
import { runPool, synthesize } from './lib/azure-tts.ts';
import { loadWords, readOverrides } from './load-words.ts';

const USD_PER_MILLION_CHARS = 15;
const dryRun = process.argv.includes('--dry-run');
if (existsSync('.env')) process.loadEnvFile('.env');

const loaded = loadWords();
const { clips, errors } = collectClips(
  loaded.words,
  readOverrides(),
  AUDIO_SETTINGS,
);
errors.unshift(...loaded.errors);
if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}

mkdirSync(AUDIO_DIR, { recursive: true });
const plan = planAudio(clips, readdirSync(AUDIO_DIR));
const cost = (plan.chars / 1e6) * USD_PER_MILLION_CHARS;
console.log(
  `clips: ${clips.length}, present: ${clips.length - plan.toGenerate.length}, ` +
    `to generate: ${plan.toGenerate.length} (${plan.chars} chars, ≈ $${cost.toFixed(2)} at $${USD_PER_MILLION_CHARS}/1M; HD voices cost more), ` +
    `orphans: ${plan.orphans.length}`,
);
if (dryRun) process.exit(0);

const key = process.env.AZURE_SPEECH_KEY;
const region = process.env.AZURE_SPEECH_REGION;
if (!key || !region) {
  console.error(
    'set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env (see .env.example)',
  );
  process.exit(1);
}

for (const f of plan.orphans) {
  unlinkSync(`${AUDIO_DIR}/${f}`);
  console.log(`deleted orphan ${f}`);
}

let generated = 0;
await runPool(plan.toGenerate, 16, async (clip) => {
  const bytes = await synthesize(clip.ssml, {
    key,
    region,
    format: AUDIO_SETTINGS.format,
  });
  const path = `${AUDIO_DIR}/${clip.file}`;
  writeFileSync(`${path}.tmp`, bytes);
  renameSync(`${path}.tmp`, path);
  if (++generated % 100 === 0)
    console.log(`${generated}/${plan.toGenerate.length}`);
});
console.log(
  `generated ${generated}, skipped ${clips.length - plan.toGenerate.length}, deleted ${plan.orphans.length}`,
);
