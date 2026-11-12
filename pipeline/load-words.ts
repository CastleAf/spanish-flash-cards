import { readdirSync, readFileSync } from 'node:fs';
import { OVERRIDES_PATH } from './audio-config.ts';
import { TtsOverrideSchema, type TtsOverride } from './lib/audio.ts';
import type { BatchItem } from './lib/batches.ts';
import { buildWords } from './lib/build.ts';
import { EnrichmentSchema, type Word } from './schema.ts';

const read = (path: string) =>
  JSON.parse(readFileSync(path, 'utf8')) as unknown;
const files = (dir: string, suffix: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(suffix))
    .sort();

/** Merges the batch inputs in data/enrich with the enrichments in data/enriched. */
export function loadWords(): {
  words: Word[];
  inflectionsById: Record<string, string[]>;
  errors: string[];
} {
  const items = files('data/enrich', '.input.json').flatMap(
    (f) => read(`data/enrich/${f}`) as BatchItem[],
  );
  const errors: string[] = [];
  const enrichments = files('data/enriched', '.json').flatMap((f) => {
    const parsed = EnrichmentSchema.array().safeParse(
      read(`data/enriched/${f}`),
    );
    if (parsed.success) return parsed.data;
    errors.push(
      ...parsed.error.issues.map(
        (i) => `${f}: ${i.path.join('.')}: ${i.message}`,
      ),
    );
    return [];
  });
  const built = buildWords(items, enrichments);
  return {
    words: built.words,
    inflectionsById: built.inflectionsById,
    errors: [...errors, ...built.errors],
  };
}

export function readOverrides(): TtsOverride[] {
  return TtsOverrideSchema.array().parse(read(OVERRIDES_PATH));
}
