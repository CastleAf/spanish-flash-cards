import type { Headword, Lexicon } from './kaikki.ts';

export type RankedLemma = { lemma: string; count: number; rank: number } & Omit<
  Headword,
  'lemma'
>;

/** A headword keeps its whole count; any other form splits its count among its headword lemmas. */
export function creditCounts(
  freq: { form: string; count: number }[],
  lexicon: Lexicon,
): Map<string, number> {
  const credits = new Map<string, number>();
  const add = (lemma: string, n: number) =>
    credits.set(lemma, (credits.get(lemma) ?? 0) + n);
  for (const { form, count } of freq) {
    if (lexicon.headwords.has(form)) {
      add(form, count);
      continue;
    }
    const lemmas = (lexicon.lemmasOfForm.get(form) ?? []).filter((l) =>
      lexicon.headwords.has(l),
    );
    for (const lemma of lemmas) add(lemma, count / lemmas.length);
  }
  return credits;
}

export function rankLemmas(
  credits: Map<string, number>,
  lexicon: Lexicon,
  limit: number,
): RankedLemma[] {
  return [...credits]
    .sort(([la, a], [lb, b]) => b - a || (la < lb ? -1 : la > lb ? 1 : 0))
    .slice(0, limit)
    .map(([lemma, count], i) => {
      const { lemma: _, ...rest } = lexicon.headwords.get(lemma)!;
      return { lemma, count, rank: i + 1, ...rest };
    });
}
