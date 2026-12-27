import { readFileSync } from 'node:fs';
import { makeWord } from '../test/fixtures';
import {
  regularTable,
  tenseForms,
  TENSES,
  type TenseId,
  type VerbTable,
} from './conjugation';
import {
  checkForm,
  drillRound,
  indexVerbs,
  searchVerbs,
  type Verb,
} from './verbs';

// The shipped tables.
const parts = JSON.parse(
  readFileSync('public/data/verbs.json', 'utf8'),
) as Record<string, Partial<VerbTable>>;
const verb = (lemma: string, en: string, rank: number): Verb => ({
  lemma,
  word: makeWord(lemma, rank, { id: `${lemma}-v`, pos: 'verb', en: [en] }),
  table: { ...regularTable(lemma), ...parts[lemma] },
});
const VERBS = [
  verb('ser', 'to be', 1),
  verb('haber', 'to have', 2),
  verb('tener', 'to have', 3),
  verb('ir', 'to go', 4),
  verb('hablar', 'to speak', 5),
  verb('comer', 'to eat', 6),
  verb('llover', 'to rain', 7),
  verb('freír', 'to fry', 8),
];
const byLemma = (lemma: string) => VERBS.find((v) => v.lemma === lemma)!;
const forms = (lemma: string, tense: TenseId) =>
  tenseForms(byLemma(lemma).table, byLemma('haber').table, tense);

describe('tables', () => {
  test.each<[string, TenseId, string]>([
    ['hablar', 'presente', 'hablo hablas habla hablamos habláis hablan'],
    ['comer', 'indefinido', 'comí comiste comió comimos comisteis comieron'],
    ['ir', 'imperfecto', 'iba ibas iba íbamos ibais iban'],
    ['tener', 'futuro', 'tendré tendrás tendrá tendremos tendréis tendrán'],
    [
      'tener',
      'subjuntivo-imperfecto',
      'tuviera/tuviese tuvieras/tuvieses tuviera/tuviese tuviéramos/tuviésemos tuvierais/tuvieseis tuvieran/tuviesen',
    ],
    ['tener', 'imperativo', ' ten tenga tengamos tened tengan'],
    ['llover', 'presente', '  llueve   '],
  ])('%s, %s', (lemma, tense, expected) => {
    expect(forms(lemma, tense)).toEqual(expected.split(' '));
  });

  test('compound tenses use haber, with every participle, and never "hay"', () => {
    expect(forms('tener', 'perfecto')[2]).toBe('ha tenido');
    expect(forms('freír', 'perfecto')[0]).toBe('he freído/he frito');
    expect(forms('ir', 'subjuntivo-pluscuamperfecto')[3]).toBe(
      'hubiéramos ido/hubiésemos ido',
    );
    expect(forms('llover', 'perfecto')).toEqual([
      '',
      '',
      'ha llovido',
      '',
      '',
      '',
    ]);
  });

  test('negative commands are the subjunctive with "no"', () => {
    expect(forms('hablar', 'imperativo-negativo')).toEqual([
      '',
      'no hables',
      'no hable',
      'no hablemos',
      'no habléis',
      'no hablen',
    ]);
  });
});

describe('searchVerbs', () => {
  const index = indexVerbs(VERBS);
  const found = (q: string) => searchVerbs(index, q).map((h) => h.verb.lemma);

  test('finds a verb by form, infinitive or English, ignoring accents', () => {
    expect(found('tuve')).toEqual(['tener']);
    expect(found('fue')[0]).toBe('ser');
    expect(found('fue')[1]).toBe('ir');
    expect(found('freir')).toEqual(['freír']);
    expect(found('speak')).toEqual(['hablar']);
    expect(found('tendrá')).toEqual(['tener']);
    expect(found('zzz')).toEqual([]);
    expect(found(' ')).toEqual([]);
  });

  test('says what the form is, preferring the accents typed', () => {
    const match = (q: string) => searchVerbs(index, q)[0]!.match;
    expect(match('habló')).toEqual({
      form: 'habló',
      labels: ['Pretérito indefinido (él, ella, usted)'],
    });
    expect(match('hablo')).toEqual({
      form: 'hablo',
      labels: ['Presente (yo)'],
    });
    expect(match('hablar')).toBeUndefined();
  });
});

describe('drills', () => {
  const tense = (id: TenseId) => TENSES.filter((t) => t.id === id);
  const haber = byLemma('haber').table;

  test('asks different forms, and skips those the verb lacks', () => {
    const all = drillRound(VERBS, haber, TENSES, Math.random);
    expect(all).toHaveLength(10);
    expect(new Set(all).size).toBe(10);
    const rain = drillRound(
      [byLemma('llover')],
      haber,
      tense('presente'),
      Math.random,
    );
    expect(rain.map((q) => q.answer)).toEqual(['llueve']);
  });

  test('checks accents, but not when they make another form', () => {
    const ask = (lemma: string, id: TenseId, i: number) =>
      drillRound([byLemma(lemma)], haber, tense(id), () => 0)[i]!;
    const spoke = ask('hablar', 'indefinido', 2); // habló
    expect(spoke.answer).toBe('habló');
    expect(checkForm(' Habló ', spoke, false)).toBe('correct');
    expect(checkForm('hablo', spoke, false)).toBe('wrong');
    const will = ask('tener', 'futuro', 0); // tendré
    expect(checkForm('tendre', will, false)).toBe('accent');
    expect(checkForm('tendre', will, true)).toBe('wrong');
    const past = ask('tener', 'subjuntivo-imperfecto', 0);
    expect(checkForm('tuviese', past, false)).toBe('correct');
  });
});
