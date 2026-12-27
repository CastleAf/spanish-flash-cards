import {
  CONDITIONAL,
  FUTURE,
  regularTable,
  seForm,
  type VerbTable,
} from '../../src/domain/conjugation.ts';
import type { KaikkiEntry } from './kaikki.ts';

type Form = NonNullable<KaikkiEntry['forms']>[number];

const MARKER_TAGS = ['table-tags', 'inflection-template', 'class'];
const SKIPPED_TAGS = [
  'combined-form',
  'vos-form',
  'archaic',
  'obsolete',
  'Argentina',
  'Uruguay',
];
// They only narrow down who is addressed, and not every table has them.
const IGNORED_TAGS = ['informal'];

/** The forms of the entry's own table: a verb used with and without "se" has a second table for the latter. */
function ownTable(entry: KaikkiEntry): Map<string, string[]> | undefined {
  const tables: Form[][] = [];
  for (const f of entry.forms ?? []) {
    if (f.tags?.includes('table-tags')) tables.push([]);
    else tables.at(-1)?.push(f);
  }
  const own = tables.find((t) =>
    t.some((f) => f.tags?.join() === 'infinitive' && f.form === entry.word),
  );
  if (!own) return undefined;
  const cells = new Map<string, string[]>();
  for (const { form, tags = [] } of own) {
    if (tags.some((t) => MARKER_TAGS.includes(t) || SKIPPED_TAGS.includes(t)))
      continue;
    const key = tags
      .filter((t) => !IGNORED_TAGS.includes(t))
      .sort()
      .join(' ');
    const forms = cells.get(key) ?? [];
    if (form !== '-' && !forms.includes(form)) forms.push(form);
    cells.set(key, forms);
  }
  return cells;
}

// Listed as participles, but never used with haber.
const ADJECTIVES = ['bendito', 'maldito', 'electo'];

const PERSONS = [
  'first-person singular',
  'second-person singular',
  'singular third-person',
  'first-person plural',
  'plural second-person',
  'plural third-person',
];

/** Reads the verb's table and checks the parts that other parts must agree with. */
export function readVerb(entry: KaikkiEntry): {
  table?: VerbTable;
  errors: string[];
} {
  const cells = ownTable(entry);
  if (!cells) return { errors: [`${entry.word}: no conjugation table`] };
  const reflexive = entry.word.endsWith('se');
  const infinitive = entry.word.replace(/se$/, '');
  const errors: string[] = [];
  const cell = (tags: string) => {
    const forms = cells.get(tags.split(' ').sort().join(' '));
    if (!forms) errors.push(`${entry.word}: no cell "${tags}"`);
    return (forms ?? [])
      .map((f) => (reflexive ? f.replace(/^(me|te|se|nos|os) /, '') : f))
      .join('/');
  };
  const six = (tags: string) => PERSONS.map((p) => cell(`${tags} ${p}`));

  const present = six('indicative present');
  const subjunctive = six('present subjunctive');
  // yacer: the vos forms (yazcás) lack their tag. "estés" is a tú form.
  subjunctive[1] = subjunctive[1]!
    .split('/')
    .filter((f, _, all) => all.length === 1 || !/[áé]s$/.test(f))
    .join('/');
  const imperative = ['', ...PERSONS.slice(1).map((p) => `imperative ${p}`)];
  // Commands follow from other forms, except some for tú (ten, haz) and "vamos".
  const derived = [
    '',
    present[2]!,
    subjunctive[2]!,
    subjunctive[3]!,
    present[4] && infinitive.slice(0, -1) + 'd',
    subjunctive[5]!,
  ];
  const table: VerbTable = {
    gerund: cell('gerund')
      .replace(/ándose$/, 'ando')
      .replace(/éndose$/, 'endo'),
    participle: cell('masculine participle past singular')
      .split('/')
      .filter((p) => !ADJECTIVES.includes(p))
      .join('/'),
    present,
    preterite: six('indicative preterite'),
    imperfect: six('imperfect indicative'),
    future: six('future indicative'),
    conditional: six('conditional indicative'),
    subjunctive,
    pastSubjunctive: six('imperfect subjunctive'),
    // Reflexive commands carry the pronoun (entrométete), so they are derived.
    imperative: reflexive
      ? derived
      : imperative.map((tags) => tags && cell(tags)),
  };

  /** Compares the forms the verb has. */
  const same = (what: string, got: string[], expected: string[]) => {
    if (got.some((f, i) => f && f !== expected[i]))
      errors.push(
        `${entry.word}: ${what} is ${got.join()}, expected ${expected.join()}`,
      );
  };
  if (infinitive !== 'ir')
    same('imperative', ['', '', ...table.imperative.slice(2)], derived);
  same(
    'negative imperative',
    imperative.map(
      (tags) => tags && cell(tags.replace('imperative', 'imperative negative')),
    ),
    subjunctive,
  );
  same(
    '-se subjunctive',
    six('imperfect imperfect-se subjunctive'),
    table.pastSubjunctive.map(seForm),
  );
  const [, , , , , they] = table.preterite;
  if (they)
    same(
      '-ra subjunctive',
      table.pastSubjunctive.filter((_, i) => i !== 3), // nosotros moves the accent
      ['ra', 'ras', 'ra', 'rais', 'ran'].map(
        (end) => they.replace(/ron$/, '') + end,
      ),
    );
  // predecir has two stems: predeciré/prediré.
  const stems = table.future
    .find((f) => f)!
    .split('/')
    .map((f) => f.replace(/[éá]$/, ''));
  const withStems = (endings: string[]) =>
    endings.map((end) => stems.map((stem) => stem + end).join('/'));
  same('future', table.future, withStems(FUTURE));
  same('conditional', table.conditional, withStems(CONDITIONAL));
  if (!/^(ser|ir)$|ver$/.test(infinitive))
    same('imperfect', table.imperfect, regularTable(infinitive).imperfect);
  return { table, errors };
}

/** Only the tenses that differ from the regular table, which the app fills in. */
export function irregularParts(
  infinitive: string,
  table: VerbTable,
): Partial<VerbTable> {
  const regular = regularTable(infinitive);
  return Object.fromEntries(
    Object.entries(table).filter(
      ([tense, forms]) =>
        String(forms) !== String(regular[tense as keyof VerbTable]),
    ),
  );
}
