import { DATA_VERSION, type Enrichment, type Word } from '../schema.ts';
import { wordId, type BatchItem } from './batches.ts';

const byRank = (a: Word, b: Word) => a.freqRank - b.freqRank;

export function buildWords(
  items: BatchItem[],
  enrichments: Enrichment[],
): {
  words: Word[];
  inflectionsById: Record<string, string[]>;
  errors: string[];
} {
  const errors: string[] = [];
  const byId = new Map(enrichments.map((e) => [e.id, e]));
  const itemIds = new Set(items.map((i) => i.id));
  for (const e of enrichments)
    if (!itemIds.has(e.id))
      errors.push(`${e.id}: enrichment has no matching batch item`);

  const built: { item: BatchItem; word: Word }[] = [];
  for (const item of items) {
    const e = byId.get(item.id);
    if (!e) {
      errors.push(`${item.id}: no enrichment`);
      continue;
    }
    const pos = e.pos ?? item.posCandidates[0]!;
    const word: Word = {
      id: item.formOf ? item.id : wordId(item.lemma, pos),
      lemma: item.lemma,
      pos,
      en: e.en,
      cefr: e.cefr,
      topics: e.topics,
      freqRank: 0,
      example: e.example,
      variant: 'es-ES',
      dataVersion: DATA_VERSION,
    };
    if (pos === 'noun') {
      const gender = item.gender ?? e.gender;
      if (gender) word.gender = gender;
      if (e.article) word.article = e.article;
    }
    const forms = item.formsByPos?.[pos];
    if (forms && (pos === 'noun' || pos === 'adj')) word.forms = forms;
    if (item.formOf) word.formOf = item.formOf;
    if (e.enNote) word.enNote = e.enNote;
    built.push({ item, word });
  }

  built.sort(
    (a, b) =>
      b.item.count - a.item.count ||
      (a.word.id < b.word.id ? -1 : a.word.id > b.word.id ? 1 : 0),
  );
  built.forEach((b, i) => (b.word.freqRank = i + 1));
  const inflectionsById: Record<string, string[]> = {};
  for (const { item, word } of built)
    inflectionsById[word.id] = item.inflections;
  return { words: built.map((b) => b.word), inflectionsById, errors };
}

const pad4 = (n: number) => String(n).padStart(4, '0');

/** Each chunk: the next `lemmasPerChunk` non-formOf words, plus every formOf word whose lemmas are all in this or an earlier chunk. */
export function chunkWords(
  words: Word[],
  lemmasPerChunk = 1000,
): { file: string; words: Word[] }[] {
  const sorted = [...words].sort(byRank);
  const lemmas = sorted.filter((w) => !w.formOf);
  const forms = sorted.filter((w) => w.formOf);
  const seen = new Set<string>();
  const placed = new Set<string>();
  const chunks: { file: string; words: Word[] }[] = [];
  for (let i = 0; i < lemmas.length; i += lemmasPerChunk) {
    const members = lemmas.slice(i, i + lemmasPerChunk);
    members.forEach((w) => seen.add(w.id));
    const chunkForms = forms.filter(
      (f) =>
        !placed.has(f.id) && f.formOf!.lemmaIds.every((id) => seen.has(id)),
    );
    chunkForms.forEach((f) => placed.add(f.id));
    chunks.push({
      file: `words-${pad4(i + 1)}-${pad4(i + lemmasPerChunk)}.json`,
      words: [...members, ...chunkForms].sort(byRank),
    });
  }
  return chunks;
}

export function checkIdStability(
  previousIds: string[],
  currentIds: string[],
  retired: string[],
): string[] {
  const current = new Set(currentIds);
  const gone = new Set(retired);
  return [
    ...previousIds
      .filter((id) => !current.has(id) && !gone.has(id))
      .map(
        (id) =>
          `${id}: missing from the new build and not in data/curated/retired.json`,
      ),
    ...currentIds
      .filter((id) => gone.has(id))
      .map(
        (id) =>
          `${id}: listed in data/curated/retired.json but present in the new build`,
      ),
  ];
}
