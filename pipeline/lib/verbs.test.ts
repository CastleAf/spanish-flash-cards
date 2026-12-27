import {
  regularTable,
  seForm,
  type VerbTable,
} from '../../src/domain/conjugation.ts';
import type { KaikkiEntry } from './kaikki.ts';
import { irregularParts, readVerb } from './verbs.ts';

const PERSONS = [
  ['first-person', 'singular'],
  ['second-person', 'singular'],
  ['third-person', 'singular'],
  ['first-person', 'plural'],
  ['second-person', 'plural'],
  ['third-person', 'plural'],
];

/** An entry shaped like Wiktionary's, with a second table for the verb with "se". */
function entryFor(word: string, table: VerbTable): KaikkiEntry {
  const forms: NonNullable<KaikkiEntry['forms']> = [
    { form: 'irregular', tags: ['table-tags'] },
    { form: 'es-conj', tags: ['inflection-template'] },
    { form: word, tags: ['infinitive'] },
    { form: table.gerund, tags: ['gerund'] },
    {
      form: table.participle,
      tags: ['masculine', 'participle', 'past', 'singular'],
    },
  ];
  const add = (cells: string[], ...tags: string[]) =>
    cells.forEach((cell, i) => {
      if (tags[0] === 'imperative' && i === 0) return;
      forms.push({ form: cell || '-', tags: [...tags, ...PERSONS[i]!] });
    });
  add(table.present, 'indicative', 'present');
  add(table.preterite, 'indicative', 'preterite');
  add(table.imperfect, 'imperfect', 'indicative');
  add(table.future, 'future', 'indicative');
  add(table.conditional, 'conditional', 'indicative');
  add(table.subjunctive, 'present', 'subjunctive');
  add(table.pastSubjunctive, 'imperfect', 'subjunctive');
  add(
    table.pastSubjunctive.map(seForm),
    'imperfect',
    'imperfect-se',
    'subjunctive',
  );
  add(table.imperative, 'imperative');
  add(table.subjunctive, 'imperative', 'negative');
  forms.push(
    {
      form: 'tenés',
      tags: ['indicative', 'present', 'second-person', 'singular', 'vos-form'],
    },
    { form: 'irregular', tags: ['table-tags'] },
    { form: `${word}se`, tags: ['infinitive'] },
    {
      form: 'me tengo',
      tags: ['first-person', 'indicative', 'present', 'singular'],
    },
  );
  return { word, pos: 'verb', forms };
}

test('a regular verb needs no stored forms', () => {
  const { table, errors } = readVerb(entryFor('comer', regularTable('comer')));
  expect(errors).toEqual([]);
  expect(irregularParts('comer', table!)).toEqual({});
});

test('keeps only the irregular tenses, without vos forms or the "se" table', () => {
  const present = ['tengo', 'tienes', 'tiene', 'tenemos', 'tenéis', 'tienen'];
  const table = { ...regularTable('tener'), present };
  table.imperative = ['', 'ten', 'tena', 'tenamos', 'tened', 'tenan'];
  const read = readVerb(entryFor('tener', table));
  expect(read.errors).toEqual([]);
  expect(irregularParts('tener', read.table!)).toEqual({
    present,
    imperative: table.imperative,
  });
});

test('reports forms that disagree with the rest of the table', () => {
  const table = regularTable('comer');
  table.conditional = table.conditional.map((f, i) => (i === 1 ? 'comías' : f));
  expect(readVerb(entryFor('comer', table)).errors).toEqual([
    expect.stringContaining('comer: conditional is'),
  ]);
});

test('an entry without a table is an error', () => {
  expect(readVerb({ word: 'comer', pos: 'verb' }).errors).toHaveLength(1);
});
