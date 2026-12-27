import type { POS } from './kaikki.ts';
import type { IrregularForm } from './irregulars.ts';
import type { RankedLemma } from './rank.ts';

export const POS_CODE: Record<POS, string> = {
  noun: 'n',
  verb: 'v',
  adj: 'adj',
  adv: 'adv',
  pron: 'pron',
  prep: 'prep',
  conj: 'conj',
  det: 'det',
  interj: 'interj',
  num: 'num',
  phrase: 'phr',
};

export const wordId = (lemma: string, pos: POS) => `${lemma}-${POS_CODE[pos]}`;

export type BatchItem = {
  id: string;
  lemma: string;
  posCandidates: POS[];
  gender?: 'm' | 'f' | 'mf';
  formsByPos?: RankedLemma['formsByPos'];
  glosses: RankedLemma['glosses'];
  count: number;
  inflections: string[];
  formOf?: { lemmaIds: string[]; description: string };
};

/** Top `lemmaCount` non-excluded ranked lemmas in rank order, then the irregular-form cards by descending count. */
export function makeBatchItems(
  ranked: RankedLemma[],
  irregulars: (IrregularForm & { count: number })[],
  lemmaCount: number,
  excluded: string[] = [],
  keptHomographs: string[] = [],
  genderOverrides: { lemma: string; gender: 'm' | 'f' | 'mf' }[] = [],
  noFeminine: string[] = [],
): BatchItem[] {
  const genderOf = new Map(genderOverrides.map((o) => [o.lemma, o.gender]));
  // A lemma spelled like an irregular form is a homograph the form card already covers.
  const kept = new Set(keptHomographs);
  const skip = new Set([
    ...excluded,
    ...irregulars.map((f) => f.form).filter((f) => !kept.has(f)),
  ]);
  const lemmaItems = ranked
    .filter((r) => !skip.has(r.lemma))
    .slice(0, lemmaCount)
    .map((r): BatchItem => {
      const item: BatchItem = {
        id: wordId(r.lemma, r.pos[0]!),
        lemma: r.lemma,
        posCandidates: r.pos,
        glosses: r.glosses,
        count: r.count,
        inflections: r.inflections,
      };
      const gender = genderOf.get(r.lemma) ?? r.gender;
      if (gender) item.gender = gender;
      if (Object.keys(r.formsByPos).length > 0) item.formsByPos = r.formsByPos;
      if (noFeminine.includes(r.lemma) && r.formsByPos.noun) {
        const { fem: _, ...noun } = r.formsByPos.noun;
        item.formsByPos = { ...r.formsByPos, noun };
      }
      return item;
    });
  const formItems = [...irregulars]
    .sort((a, b) => b.count - a.count || (a.form < b.form ? -1 : 1))
    .map((f): BatchItem => ({
      id: `${f.form}-form`,
      lemma: f.form,
      posCandidates: ['verb'],
      glosses: {},
      count: f.count,
      inflections: [f.form],
      formOf: {
        lemmaIds: f.lemmas.map((l) => wordId(l, 'verb')),
        description: f.description,
      },
    }));
  return [...lemmaItems, ...formItems];
}

export function splitBatches<T>(items: T[], size = 200): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    batches.push(items.slice(i, i + size));
  return batches;
}
