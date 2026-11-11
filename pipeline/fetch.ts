import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { downloadedAtFor } from './lib/manifest.ts';

const RAW_DIR = 'data/raw';

const SOURCES = [
  {
    url: 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/es/es_50k.txt',
    file: 'es_50k.txt',
  },
  {
    url: 'https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl',
    file: 'kaikki-es.jsonl',
  },
];

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

async function download(url: string, path: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`GET ${url} failed: ${res.status}`);
  const tmp = `${path}.part`;
  try {
    await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
    await rename(tmp, path);
  } catch (err) {
    await rm(tmp, { force: true });
    throw err;
  }
}

async function sha256(path: string): Promise<string> {
  const hash = createHash('sha256');
  const sink = new Transform({
    transform(chunk, _enc, cb) {
      hash.update(chunk);
      cb();
    },
  });
  await pipeline(
    createReadStream(path),
    sink.on('data', () => {}),
  );
  return hash.digest('hex');
}

await mkdir(RAW_DIR, { recursive: true });
const previous: { file: string; downloadedAt: string }[] = await readFile(
  `${RAW_DIR}/manifest.json`,
  'utf8',
).then(JSON.parse, () => []);
const manifest = [];
for (const { url, file } of SOURCES) {
  const path = `${RAW_DIR}/${file}`;
  const downloaded = !(await exists(path));
  if (!downloaded) {
    console.log(`skip ${file} (exists)`);
  } else {
    console.log(`download ${url}`);
    await download(url, path);
  }
  const { size, mtime } = await stat(path);
  manifest.push({
    url,
    file,
    bytes: size,
    sha256: await sha256(path),
    downloadedAt: downloadedAtFor({
      downloaded,
      previous: previous.find((e) => e.file === file)?.downloadedAt,
      mtime,
      now: new Date(),
    }),
  });
}
await writeFile(
  `${RAW_DIR}/manifest.json`,
  JSON.stringify(manifest, null, 2) + '\n',
);
console.log(`wrote ${RAW_DIR}/manifest.json`);
