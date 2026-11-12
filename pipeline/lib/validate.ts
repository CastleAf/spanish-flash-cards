import { WordSchema, type Word } from '../schema.ts';

export interface ValidateOptions {
  /** Rule 8: every formOf.lemmaIds entry must be the id of a word in the set. Default true. */
  checkFormOfTargets?: boolean;
}

/** Lowercase (es locale, accents kept), strip punctuation, collapse spaces, pad with spaces. */
function tokens(text: string): string[] {
  return text
    .toLocaleLowerCase('es')
    .replace(/[¿¡!?.,;:"«»]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

const pad = (text: string) => ` ${tokens(text).join(' ')} `;

const VOWELS = 'aeiouáéíóúü';
const STRONG = 'aeoáéó';
const ACCENTED = 'áéíóú';

/** Syllable nuclei (vowel groups): two strong vowels, or a vowel next to an accented i/u, are a hiatus. */
function nuclei(word: string): { start: number; text: string }[] {
  const out: { start: number; text: string }[] = [];
  let current: { start: number; text: string } | undefined;
  let prev = '';
  [...word].forEach((c, i) => {
    if (!VOWELS.includes(c)) {
      current = undefined;
      return;
    }
    const hiatus =
      (STRONG.includes(prev) && STRONG.includes(c)) ||
      'íú'.includes(prev) ||
      'íú'.includes(c);
    if (current && !hiatus) current.text += c;
    else {
      current = { start: i, text: c };
      out.push(current);
    }
    prev = c;
  });
  return out;
}

/** True when the word's first syllable is a stressed (h)a/(h)á, reading stress from the spelling. */
export function startsWithStressedA(lemma: string): boolean {
  const word = lemma.toLocaleLowerCase('es');
  const groups = nuclei(word);
  const first = groups[0];
  if (!first || !'aá'.includes(first.text[0]!)) return false;
  if (first.start !== 0 && !(first.start === 1 && word[0] === 'h'))
    return false;
  const accented = groups.findIndex((g) =>
    [...g.text].some((c) => ACCENTED.includes(c)),
  );
  const last = word[word.length - 1]!;
  const stressed =
    accented >= 0
      ? accented
      : groups.length === 1
        ? 0
        : VOWELS.includes(last) || last === 'n' || last === 's'
          ? groups.length - 2
          : groups.length - 1;
  return stressed === 0;
}

/** Returns human-readable errors, each prefixed with the word id; empty means valid. */
export function validateWords(
  words: unknown[],
  inflectionsById: Record<string, string[]>,
  { checkFormOfTargets = true }: ValidateOptions = {},
): string[] {
  const errors: string[] = [];
  const valid: Word[] = [];

  words.forEach((raw, i) => {
    const parsed = WordSchema.safeParse(raw);
    if (parsed.success) {
      valid.push(parsed.data);
      return;
    }
    const rawId = (raw as { id?: unknown } | null)?.id;
    const id = typeof rawId === 'string' ? rawId : `(index ${i})`;
    for (const issue of parsed.error.issues) {
      errors.push(
        `${id}: ${issue.path.join('.') || '(word)'}: ${issue.message}`,
      );
    }
  });

  const ids = new Set<string>();
  const ranks = new Set<number>();
  for (const w of valid) {
    if (ids.has(w.id)) errors.push(`${w.id}: duplicate id`);
    ids.add(w.id);
    if (ranks.has(w.freqRank))
      errors.push(`${w.id}: duplicate freqRank ${w.freqRank}`);
    ranks.add(w.freqRank);
  }

  for (const w of valid) {
    if (w.pos === 'noun') {
      if (!w.gender) errors.push(`${w.id}: noun without gender`);
      else if (!w.article && w.gender !== 'mf')
        errors.push(`${w.id}: noun without article`);
      if (w.gender && w.article) {
        const masculine = w.article === 'el' || w.article === 'los';
        // Feminine singular: el exactly when the first syllable is a stressed (h)a (el agua, la ayuda).
        const stressedA = w.gender === 'f' && startsWithStressedA(w.lemma);
        const ok =
          w.gender === 'mf' ||
          (w.gender === 'm' && masculine) ||
          (w.gender === 'f' &&
            (w.article === 'las' ||
              (w.article === 'el' && stressedA) ||
              (w.article === 'la' && !stressedA)));
        if (!ok)
          errors.push(
            w.article === 'la' && stressedA
              ? `${w.id}: article 'la' must be 'el': '${w.lemma}' starts with a stressed (h)a`
              : `${w.id}: article '${w.article}' does not match gender '${w.gender}'`,
          );
      }
    } else {
      if (w.gender) errors.push(`${w.id}: non-noun with gender '${w.gender}'`);
      if (w.article)
        errors.push(`${w.id}: non-noun with article '${w.article}'`);
    }

    if (w.forms && w.pos !== 'noun' && w.pos !== 'adj')
      errors.push(`${w.id}: forms are only for nouns and adjectives`);

    const haystack = pad(w.example.es);
    const targets = [w.lemma, ...(inflectionsById[w.id] ?? [])];
    if (!targets.some((t) => haystack.includes(pad(t)))) {
      errors.push(
        `${w.id}: example does not contain '${w.lemma}' or a known form`,
      );
    }

    const count = tokens(w.example.es).length;
    if (count < 5 || count > 12) {
      errors.push(`${w.id}: example has ${count} words (needs 5-12)`);
    }

    if (checkFormOfTargets && w.formOf) {
      for (const target of w.formOf.lemmaIds) {
        if (target === w.id || !ids.has(target)) {
          errors.push(
            `${w.id}: formOf target '${target}' is not another word in the set`,
          );
        }
      }
    }
  }
  return errors;
}
