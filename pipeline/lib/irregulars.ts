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

/** Frequent surface forms that inflect a top-ranked verb other than themselves. `lemmas` are those verbs, sorted. */
export function irregularCandidates(
  freq: FrequencyEntry[],
  lexicon: Lexicon,
  rankedTop: Set<string>,
  maxSurfaceRank: number,
): IrregularCandidate[] {
  const byRank = [...freq].sort(
    (a, b) =>
      b.count - a.count || (a.form < b.form ? -1 : a.form > b.form ? 1 : 0),
  );
  const candidates: IrregularCandidate[] = [];
  for (const { form, count } of byRank.slice(0, maxSurfaceRank)) {
    const lemmas = (lexicon.lemmasOfForm.get(form) ?? [])
      .filter(
        (l) =>
          l !== form &&
          rankedTop.has(l) &&
          lexicon.headwords.get(l)?.pos.includes('verb'),
      )
      .sort();
    if (lemmas.length > 0) candidates.push({ form, count, lemmas });
  }
  return candidates;
}
