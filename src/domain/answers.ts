import type { Settings } from './settings';
import type { Word } from './types';

/** `accent`: right except for accents. `other`: a different word with the same meaning. */
export type Verdict = 'correct' | 'accent' | 'other' | 'wrong';

export const clean = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Drops á à ü marks but keeps ñ, which is a letter of its own (año is not ano). */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300\u0301\u0308]/g, '')
    .normalize('NFC');

function accepted(word: Word, requireArticle: boolean): string[] {
  const articles = word.article
    ? [word.article]
    : word.gender === 'mf'
      ? ['el', 'la']
      : [];
  const fem = word.pos === 'adj' ? word.forms?.fem : undefined;
  return [word.lemma, ...(fem ? [fem] : [])].flatMap((form) => [
    ...articles.map((a) => `${a} ${form}`),
    ...(requireArticle && word.article ? [] : [form]),
  ]);
}

const sharesMeaning = (a: Word, b: Word) => a.en.some((m) => b.en.includes(m));

export function checkAnswer(
  typed: string,
  word: Word,
  words: readonly Word[],
  settings: Pick<Settings, 'strictAccents' | 'requireArticle'>,
): Verdict {
  const answer = clean(typed);
  const forms = accepted(word, settings.requireArticle);
  if (forms.includes(answer)) return 'correct';
  const loose = (list: string[]) => list.map(fold).includes(fold(answer));
  if (loose(forms)) return settings.strictAccents ? 'wrong' : 'accent';
  return words.some(
    (w) =>
      w.lemma !== word.lemma &&
      sharesMeaning(w, word) &&
      loose(accepted(w, false)),
  )
    ? 'other'
    : 'wrong';
}

/** The word and up to 3 others of the same kind (preferably sharing a topic), shuffled; no two share a meaning. */
export function answerChoices(
  word: Word,
  words: readonly Word[],
  random: () => number,
): Word[] {
  const likeness = (w: Word) =>
    (!w.formOf === !word.formOf ? 2 : 0) +
    (w.topics.some((t) => word.topics.includes(t)) ? 1 : 0);
  const ranked = words
    .filter((w) => w.pos === word.pos && w.lemma !== word.lemma)
    .map((w) => ({ w, key: likeness(w) + random() }))
    .sort((a, b) => b.key - a.key);
  const picked = [word];
  for (const { w } of ranked) {
    if (picked.length === 4) break;
    if (!picked.some((p) => sharesMeaning(p, w))) picked.push(w);
  }
  return picked
    .map((w) => ({ w, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ w }) => w);
}
