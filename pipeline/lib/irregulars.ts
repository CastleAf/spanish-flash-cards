import type { FrequencyEntry } from './frequency.ts';
import type { Lexicon } from './kaikki.ts';

export type IrregularForm = {
  form: string;
  lemmas: string[];
  description: string;
};

export type IrregularCandidate = {
  form: string;
  count: number;
  lemmas: string[];
};

/** Frequent surface forms that aren't headwords but inflect a top-ranked verb. `lemmas` are those verbs, sorted. */
export function irregularCandidates(
  freq: FrequencyEntry[],
  lexicon: Lexicon,
  rankedTop: Set<string>,
  maxSurfaceRank: number,
): IrregularCandidate[] {
  const candidates: IrregularCandidate[] = [];
  for (const { form, count } of freq.slice(0, maxSurfaceRank)) {
    if (lexicon.headwords.has(form)) continue;
    const lemmas = (lexicon.lemmasOfForm.get(form) ?? [])
      .filter(
        (l) =>
          rankedTop.has(l) && lexicon.headwords.get(l)?.pos.includes('verb'),
      )
      .sort();
    if (lemmas.length > 0) candidates.push({ form, count, lemmas });
  }
  return candidates;
}
