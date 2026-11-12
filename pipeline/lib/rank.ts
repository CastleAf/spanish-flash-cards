import type { Headword, Lexicon } from './kaikki.ts';

export type RankedLemma = { lemma: string; count: number; rank: number } & Omit<
  Headword,
  'lemma'
>;

/** The headwords a form's count goes to: itself if it is a headword, else the headwords it is a form of. */
function creditedLemmas(form: string, lexicon: Lexicon): string[] {
  if (lexicon.headwords.has(form)) return [form];
  return (lexicon.lemmasOfForm.get(form) ?? []).filter((l) =>
    lexicon.headwords.has(l),
  );
}

/** A headword keeps its whole count; any other form splits its count among its headword lemmas. */
export function creditCounts(
  freq: { form: string; count: number }[],
  lexicon: Lexicon,
): Map<string, number> {
  const credits = new Map<string, number>();
  const add = (lemma: string, n: number) =>
    credits.set(lemma, (credits.get(lemma) ?? 0) + n);
  for (const { form, count } of freq) {
    const lemmas = creditedLemmas(form, lexicon);
    for (const lemma of lemmas) add(lemma, count / lemmas.length);
  }
  return credits;
}

/** Guard: forms among the `top` most frequent (freq is sorted by count) whose count would credit no headword, minus the ignored ones. */
export function uncreditedForms(
  freq: { form: string; count: number }[],
  lexicon: Lexicon,
  top: number,
  ignored: string[],
): string[] {
  const skip = new Set(ignored);
  return freq
    .slice(0, top)
    .map((f) => f.form)
    .filter(
      (form) => !skip.has(form) && creditedLemmas(form, lexicon).length === 0,
    );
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
