import { clean, fold, type Verdict } from './answers';
import {
  alternatives,
  personLabels,
  tenseForms,
  TENSES,
  type Tense,
  type TenseId,
  type VerbTable,
} from './conjugation';
import type { Word } from './types';
import { matchesQuery, normalizeForSearch } from './words';

export interface Verb {
  lemma: string;
  word: Word;
  table: VerbTable;
}

/** Tenses whose forms are one word, plus gerund and participle: what search looks through. */
const ONE_WORD: { label: string; tense: TenseId }[] = TENSES.filter((t) =>
  [
    'presente',
    'indefinido',
    'imperfecto',
    'futuro',
    'condicional',
    'subjuntivo-presente',
    'subjuntivo-imperfecto',
    'imperativo',
  ].includes(t.id),
).map((t) => ({ label: t.name, tense: t.id }));

interface IndexedForm {
  key: string; // normalised for search
  form: string;
  label: string;
}
export type VerbIndex = { verb: Verb; forms: IndexedForm[] }[];

/** Takes a moment for all verbs, so build it once. */
export function indexVerbs(verbs: readonly Verb[]): VerbIndex {
  return verbs.map((verb) => {
    const forms: IndexedForm[] = [];
    const add = (cell: string, label: string) => {
      for (const form of alternatives(cell))
        forms.push({ key: normalizeForSearch(form), form, label });
    };
    for (const { label, tense } of ONE_WORD)
      // None of these tenses needs haber.
      tenseForms(verb.table, verb.table, tense).forEach((cell, i) =>
        add(cell, `${label} (${personLabels(tense)[i]})`),
      );
    add(verb.table.gerund, 'Gerundio');
    add(verb.table.participle, 'Participio');
    return { verb, forms };
  });
}

export interface VerbHit {
  verb: Verb;
  /** The conjugated form that matched, and what it is. */
  match?: { form: string; labels: string[] };
}

/** Best first: the infinitive, a form (tuve → tener), the start of an infinitive or its English, the start of a form. */
export function searchVerbs(index: VerbIndex, query: string): VerbHit[] {
  const q = normalizeForSearch(query);
  if (!q) return [];
  const typed = query.trim().toLowerCase();
  const hits: (VerbHit & { rank: number })[] = [];
  for (const { verb, forms } of index) {
    const describe = (found: IndexedForm[]) => {
      // hablo and habló are the same to the search: prefer the one typed.
      const { form } = found.find((f) => f.form === typed) ?? found[0]!;
      const labels = found.filter((f) => f.form === form).map((f) => f.label);
      return { form, labels };
    };
    const exact = forms.filter((f) => f.key === q);
    const started = forms.filter((f) => f.key.startsWith(q));
    if (normalizeForSearch(verb.lemma) === q) hits.push({ verb, rank: 0 });
    else if (exact.length > 0)
      hits.push({ verb, rank: 1, match: describe(exact) });
    else if (matchesQuery(verb.word, q)) hits.push({ verb, rank: 2 });
    else if (started.length > 0)
      hits.push({ verb, rank: 3, match: describe(started) });
  }
  // The index is in frequency order, and the sort is stable.
  return hits.sort((a, b) => a.rank - b.rank);
}

export interface DrillQuestion {
  verb: Verb;
  tense: Tense;
  person: string;
  answer: string;
}

/** Up to `count` different random forms of the verbs. `random` returns [0, 1). */
export function drillRound(
  verbs: readonly Verb[],
  haber: VerbTable,
  tenses: readonly Tense[],
  random: () => number,
  count = 10,
): DrillQuestion[] {
  return verbs
    .flatMap((verb) =>
      tenses.flatMap((tense) =>
        tenseForms(verb.table, haber, tense.id).map((answer, i) => ({
          verb,
          tense,
          person: personLabels(tense.id)[i]!,
          answer,
        })),
      ),
    )
    .filter((q) => q.answer)
    .map((q) => ({ q, key: random() }))
    .sort((a, b) => a.key - b.key)
    .slice(0, count)
    .map(({ q }) => q);
}

/** A missing accent passes with a note, unless it makes another form of the verb (hablo for habló). */
export function checkForm(
  typed: string,
  { answer, verb }: DrillQuestion,
  strictAccents: boolean,
): Exclude<Verdict, 'other'> {
  const given = clean(typed);
  const accepted = alternatives(answer);
  if (accepted.includes(given)) return 'correct';
  if (strictAccents || !accepted.map(fold).includes(fold(given)))
    return 'wrong';
  const others = Object.values(verb.table).flat().flatMap(alternatives);
  return others.includes(given) ? 'wrong' : 'accent';
}
