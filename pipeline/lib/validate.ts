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
        const ok =
          w.gender === 'mf' ||
          (w.gender === 'm' && masculine) ||
          (w.gender === 'f' &&
            (w.article === 'la' ||
              w.article === 'las' ||
              (w.article === 'el' && /^h?[aá]/.test(w.lemma))));
        if (!ok)
          errors.push(
            `${w.id}: article '${w.article}' does not match gender '${w.gender}'`,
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
