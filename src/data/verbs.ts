import { regularTable, type VerbTable } from '../domain/conjugation';
import type { Word } from '../domain/types';
import type { Verb } from '../domain/verbs';
import { getJson } from './words';

let parts: Promise<Record<string, Partial<VerbTable>>> | undefined;

/** The app's verbs with their full tables, most common first. The file is read once; a failed read can be retried. */
export async function loadVerbs(words: readonly Word[]): Promise<Verb[]> {
  parts ??= getJson<Record<string, Partial<VerbTable>>>(
    (url) => fetch(url),
    '/data/verbs.json',
  );
  const irregular = await parts.catch((err: unknown) => {
    parts = undefined;
    throw err;
  });
  return words
    .filter((w) => w.pos === 'verb' && !w.formOf)
    .map((word) => ({ word, lemma: word.lemma.replace(/se$/, '') }))
    .filter(({ lemma }) => lemma in irregular)
    .map((v) => ({
      ...v,
      table: { ...regularTable(v.lemma), ...irregular[v.lemma] },
    }))
    .sort((a, b) => a.word.freqRank - b.word.freqRank);
}
