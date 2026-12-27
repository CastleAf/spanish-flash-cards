/** A cell may hold alternatives, preferred first: "tuviera/tuviese". Empty: the verb lacks that form. */
export type Forms = string[];

/** Six forms per tense: yo, tú, él, nosotros, vosotros, ellos. The other tenses follow from these. */
export interface VerbTable {
  gerund: string;
  participle: string;
  present: Forms;
  preterite: Forms;
  imperfect: Forms;
  future: Forms;
  conditional: Forms;
  subjunctive: Forms;
  /** The -ra forms; the -se forms follow from them. */
  pastSubjunctive: Forms;
  /** Affirmative; the yo form is empty. */
  imperative: Forms;
}

export const alternatives = (cell: string) => (cell ? cell.split('/') : []);
const each = (cell: string, change: (form: string) => string) =>
  alternatives(cell).map(change).join('/');

const ENDINGS = {
  ar: {
    gerund: 'ando',
    participle: 'ado',
    present: ['o', 'as', 'a', 'amos', 'áis', 'an'],
    preterite: ['é', 'aste', 'ó', 'amos', 'asteis', 'aron'],
    imperfect: ['aba', 'abas', 'aba', 'ábamos', 'abais', 'aban'],
    subjunctive: ['e', 'es', 'e', 'emos', 'éis', 'en'],
    pastSubjunctive: ['ara', 'aras', 'ara', 'áramos', 'arais', 'aran'],
    imperative: ['', 'a', 'e', 'emos', 'ad', 'en'],
  },
  er: {
    gerund: 'iendo',
    participle: 'ido',
    present: ['o', 'es', 'e', 'emos', 'éis', 'en'],
    preterite: ['í', 'iste', 'ió', 'imos', 'isteis', 'ieron'],
    imperfect: ['ía', 'ías', 'ía', 'íamos', 'íais', 'ían'],
    subjunctive: ['a', 'as', 'a', 'amos', 'áis', 'an'],
    pastSubjunctive: ['iera', 'ieras', 'iera', 'iéramos', 'ierais', 'ieran'],
    imperative: ['', 'e', 'a', 'amos', 'ed', 'an'],
  },
};
const IR = {
  ...ENDINGS.er,
  present: ['o', 'es', 'e', 'imos', 'ís', 'en'],
  imperative: ['', 'e', 'a', 'amos', 'id', 'an'],
};
export const FUTURE = ['é', 'ás', 'á', 'emos', 'éis', 'án'];
export const CONDITIONAL = ENDINGS.er.imperfect;

/** The table the verb would have if it were fully regular, with no spelling changes (tocé, not toqué). */
export function regularTable(infinitive: string): VerbTable {
  const stem = infinitive.slice(0, -2);
  const kind = infinitive.slice(-2).replace('í', 'i');
  const ends = kind === 'ar' ? ENDINGS.ar : kind === 'er' ? ENDINGS.er : IR;
  const add = (base: string, endings: string[]) =>
    endings.map((e) => (e ? base + e : ''));
  return {
    gerund: stem + ends.gerund,
    participle: stem + ends.participle,
    present: add(stem, ends.present),
    preterite: add(stem, ends.preterite),
    imperfect: add(stem, ends.imperfect),
    future: add(stem + kind, FUTURE),
    conditional: add(stem + kind, CONDITIONAL),
    subjunctive: add(stem, ends.subjunctive),
    pastSubjunctive: add(stem, ends.pastSubjunctive),
    imperative: add(stem, ends.imperative),
  };
}

/** tuviera → tuviese. */
export const seForm = (cell: string) =>
  each(cell, (f) => f.replace(/ra(s|mos|is|n)?$/, 'se$1'));

export const TENSES = [
  { id: 'presente', name: 'Presente', en: 'Present', mood: 'Indicative' },
  {
    id: 'perfecto',
    name: 'Pretérito perfecto',
    en: 'Present perfect',
    mood: 'Indicative',
  },
  {
    id: 'indefinido',
    name: 'Pretérito indefinido',
    en: 'Preterite',
    mood: 'Indicative',
  },
  {
    id: 'imperfecto',
    name: 'Pretérito imperfecto',
    en: 'Imperfect',
    mood: 'Indicative',
  },
  {
    id: 'pluscuamperfecto',
    name: 'Pluscuamperfecto',
    en: 'Past perfect',
    mood: 'Indicative',
  },
  { id: 'futuro', name: 'Futuro', en: 'Future', mood: 'Indicative' },
  {
    id: 'futuro-perfecto',
    name: 'Futuro perfecto',
    en: 'Future perfect',
    mood: 'Indicative',
  },
  {
    id: 'condicional',
    name: 'Condicional',
    en: 'Conditional',
    mood: 'Indicative',
  },
  {
    id: 'condicional-perfecto',
    name: 'Condicional perfecto',
    en: 'Conditional perfect',
    mood: 'Indicative',
  },
  {
    id: 'subjuntivo-presente',
    name: 'Presente de subjuntivo',
    en: 'Present subjunctive',
    mood: 'Subjunctive',
  },
  {
    id: 'subjuntivo-imperfecto',
    name: 'Imperfecto de subjuntivo',
    en: 'Imperfect subjunctive',
    mood: 'Subjunctive',
  },
  {
    id: 'subjuntivo-perfecto',
    name: 'Perfecto de subjuntivo',
    en: 'Perfect subjunctive',
    mood: 'Subjunctive',
  },
  {
    id: 'subjuntivo-pluscuamperfecto',
    name: 'Pluscuamperfecto de subjuntivo',
    en: 'Past perfect subjunctive',
    mood: 'Subjunctive',
  },
  {
    id: 'imperativo',
    name: 'Imperativo',
    en: 'Commands',
    mood: 'Imperative',
  },
  {
    id: 'imperativo-negativo',
    name: 'Imperativo negativo',
    en: 'Negative commands',
    mood: 'Imperative',
  },
] as const;
export type Tense = (typeof TENSES)[number];
export type TenseId = Tense['id'];

const PERSONS = [
  'yo',
  'tú',
  'él, ella, usted',
  'nosotros',
  'vosotros',
  'ellos, ellas, ustedes',
];
const COMMAND_PERSONS = ['', 'tú', 'usted', 'nosotros', 'vosotros', 'ustedes'];
export const personLabels = (tense: TenseId) =>
  tense.startsWith('imperativo') ? COMMAND_PERSONS : PERSONS;

/** The six forms of any tense. `haber` is the table of haber, for the compound tenses. */
export function tenseForms(
  t: VerbTable,
  haber: VerbTable,
  tense: TenseId,
): Forms {
  const withSe = (forms: Forms) =>
    forms.map((f) => (f ? `${f}/${seForm(f)}` : ''));
  // "ha/hay": only the first is an auxiliary. A person the verb lacks has no compound either.
  const compound = (aux: Forms) =>
    aux.map((a, i) =>
      t.imperfect[i]
        ? alternatives(t.participle)
            .map((p) => `${a.split('/')[0]} ${p}`)
            .join('/')
        : '',
    );
  switch (tense) {
    case 'presente':
      return t.present;
    case 'perfecto':
      return compound(haber.present);
    case 'indefinido':
      return t.preterite;
    case 'imperfecto':
      return t.imperfect;
    case 'pluscuamperfecto':
      return compound(haber.imperfect);
    case 'futuro':
      return t.future;
    case 'futuro-perfecto':
      return compound(haber.future);
    case 'condicional':
      return t.conditional;
    case 'condicional-perfecto':
      return compound(haber.conditional);
    case 'subjuntivo-presente':
      return t.subjunctive;
    case 'subjuntivo-imperfecto':
      return withSe(t.pastSubjunctive);
    case 'subjuntivo-perfecto':
      return compound(haber.subjunctive);
    case 'subjuntivo-pluscuamperfecto': {
      const ra = compound(haber.pastSubjunctive);
      const se = compound(haber.pastSubjunctive.map(seForm));
      return ra.map((f, i) => (f ? `${f}/${se[i]}` : ''));
    }
    case 'imperativo':
      return t.imperative;
    case 'imperativo-negativo':
      return t.subjunctive.map((f, i) =>
        i === 0 || !t.imperative[i] ? '' : each(f, (x) => `no ${x}`),
      );
  }
}
