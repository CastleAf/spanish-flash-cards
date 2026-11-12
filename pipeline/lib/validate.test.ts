import { describe, expect, expectTypeOf, test } from 'vitest';
import type { z } from 'zod';
import { PosSchema, WordSchema, type Word } from '../schema.ts';
import { TOPICS } from '../taxonomy.ts';
import type { POS } from './kaikki.ts';
import { startsWithStressedA, validateWords } from './validate.ts';

const perro: Word = {
  id: 'perro-n',
  lemma: 'perro',
  pos: 'noun',
  gender: 'm',
  article: 'el',
  forms: { fem: 'perra', plural: 'perros' },
  en: ['dog'],
  cefr: 'A1',
  topics: ['animals'],
  freqRank: 1,
  example: {
    es: 'Mi perro duerme en el sofá.',
    en: 'My dog sleeps on the sofa.',
  },
  variant: 'es-ES',
  dataVersion: 1,
};
const agua: Word = {
  ...perro,
  id: 'agua-n',
  lemma: 'agua',
  gender: 'f',
  article: 'la',
  freqRank: 2,
  example: {
    es: 'Quiero un vaso de agua fría.',
    en: 'I want a glass of cold water.',
  },
};
const casa: Word = {
  ...perro,
  id: 'casa-n',
  lemma: 'casa',
  gender: 'f',
  article: 'la',
  freqRank: 3,
  example: { es: 'Mi casa es muy grande.', en: 'My house is very big.' },
};
const ex = (es: string) => ({ es, en: 'x' });
const first = (words: unknown[], infl: Record<string, string[]> = {}) =>
  validateWords(words, infl)[0];

test('PosSchema matches the POS union', () => {
  expectTypeOf<z.infer<typeof PosSchema>>().toEqualTypeOf<POS>();
  expect(TOPICS).toHaveLength(28);
});

test('a valid word passes', () => {
  expect(validateWords([perro], { 'perro-n': ['perros', 'perra'] })).toEqual(
    [],
  );
  expect(WordSchema.safeParse(perro).success).toBe(true);
});

test('schema errors are prefixed with the id', () => {
  expect(first([{ ...perro, topics: ['nope'] }])).toMatch(/^perro-n: .*topics/);
  expect(first([{ ...perro, topics: [] }])).toMatch(/^perro-n: /);
  expect(first([{ ...perro, cefr: 'D1' }])).toMatch(/^perro-n: /);
});

test('duplicate id and duplicate freqRank are reported', () => {
  expect(first([perro, { ...casa, id: 'perro-n' }])).toMatch(
    /^perro-n: duplicate id/,
  );
  expect(
    validateWords([perro, { ...casa, freqRank: 1 }], {}).join('\n'),
  ).toMatch(/casa-n: duplicate freqRank/);
});

test('noun gender and article rules', () => {
  const { gender: _g, ...noGender } = perro;
  expect(first([noGender])).toMatch(/^perro-n: noun without gender/);
  const { article: _a, ...noArticle } = perro;
  expect(first([noArticle])).toMatch(/^perro-n: noun without article/);
  expect(validateWords([{ ...noArticle, gender: 'mf' }], {})).toEqual([]);
});

describe('feminine nouns take el exactly when the first syllable is a stressed (h)a', () => {
  const fem = (lemma: string, article: 'el' | 'la') => ({
    ...agua,
    id: `${lemma}-n`,
    lemma,
    article,
    example: ex(`Hoy veo ${lemma} en la casa nueva.`),
  });
  const stressed = [
    'agua',
    'arma',
    'alma',
    'hambre',
    'habla',
    'ama',
    'alta',
    'área',
    'águila',
    'hacha',
    'aula',
  ];
  const unstressed = [
    'ayuda',
    'habitación',
    'atención',
    'acción',
    'harina',
    'amiga',
    'casa',
    'aceituna',
    'abeja',
  ];
  test.each(stressed)('el %s is required', (lemma) => {
    expect(validateWords([fem(lemma, 'el')], {})).toEqual([]);
    expect(first([fem(lemma, 'la')])).toMatch(
      new RegExp(`^${lemma}-n: article 'la' .*stressed`),
    );
  });
  test.each(unstressed)('la %s is required', (lemma) => {
    expect(validateWords([fem(lemma, 'la')], {})).toEqual([]);
    expect(first([fem(lemma, 'el')])).toMatch(
      new RegExp(`^${lemma}-n: article 'el' does not match gender 'f'`),
    );
  });
  test('las stays valid for plural-only feminine nouns', () => {
    for (const lemma of ['afueras', 'armas'])
      expect(
        validateWords([{ ...fem(lemma, 'la'), article: 'las' }], {}),
      ).toEqual([]);
  });
});

test('startsWithStressedA reads stress from spelling', () => {
  // monosyllables count as stressed
  expect(startsWithStressedA('haz')).toBe(true);
  expect(startsWithStressedA('mar')).toBe(false);
  // written accent wins
  expect(startsWithStressedA('árbol')).toBe(true);
  expect(startsWithStressedA('alcázar')).toBe(false);
  // consonant ending other than n/s: last syllable stressed
  expect(startsWithStressedA('azar')).toBe(false);
  // hiatus of two strong vowels is two syllables; strong+weak is one
  expect(startsWithStressedA('aeda')).toBe(false);
  expect(startsWithStressedA('aura')).toBe(true);
  // an accented weak vowel breaks the diphthong
  expect(startsWithStressedA('aúlla')).toBe(false);
  // vowel endings, n and s: penultimate syllable stressed
  expect(startsWithStressedA('alas')).toBe(true);
  expect(startsWithStressedA('hablan')).toBe(true);
  expect(startsWithStressedA('ola')).toBe(false);
});

test('el with other feminine nouns is rejected', () => {
  expect(first([{ ...casa, article: 'el' }])).toMatch(/^casa-n: article/);
});

test('article/gender mismatch is rejected for masculine too', () => {
  expect(first([{ ...perro, article: 'la' }])).toMatch(/^perro-n: article/);
  expect(first([{ ...casa, article: 'los' }])).toMatch(/^casa-n: article/);
});

test('non-nouns cannot have gender or article', () => {
  const adv: Word = {
    ...perro,
    id: 'bien-adv',
    lemma: 'bien',
    pos: 'adv',
    example: ex('Hoy me siento muy bien conmigo misma.'),
  };
  const { gender: _g, article: _a, forms: _f, ...clean } = adv;
  expect(validateWords([clean], {})).toEqual([]);
  expect(first([adv])).toMatch(/^bien-adv: .*(gender|article)/);
  expect(first([{ ...clean, gender: 'm' }])).toMatch(
    /^bien-adv: non-noun with gender/,
  );
  expect(first([{ ...clean, article: 'el' }])).toMatch(
    /^bien-adv: non-noun with article/,
  );
});

test('forms appear only on nouns and adjectives', () => {
  const adj: Word = {
    ...perro,
    id: 'rojo-adj',
    lemma: 'rojo',
    pos: 'adj',
    forms: { fem: 'roja', plural: 'rojos' },
    example: ex('Mi coche nuevo es rojo y grande.'),
  };
  const { gender: _g, article: _a, ...cleanAdj } = adj;
  expect(validateWords([cleanAdj], {})).toEqual([]);
  const { forms: _f, ...verb } = cleanAdj;
  const ser = {
    ...verb,
    id: 'ser-v',
    lemma: 'ser',
    pos: 'verb',
    example: ex('Quiero ser médico como mi padre.'),
  };
  expect(validateWords([ser], {})).toEqual([]);
  expect(first([{ ...ser, forms: { plural: 'seres' } }])).toMatch(
    /^ser-v: forms are only for nouns and adjectives/,
  );
});

test('an inflected form in the example counts', () => {
  expect(
    validateWords(
      [
        {
          ...perro,
          example: {
            es: 'Los perros duermen en el sofá.',
            en: 'The dogs sleep on the sofa.',
          },
        },
      ],
      { 'perro-n': ['perros'] },
    ),
  ).toEqual([]);
});

test('an example without the word is rejected', () => {
  expect(
    first([{ ...perro, example: ex('El gato duerme en el sofá.') }]),
  ).toMatch(/^perro-n: .*does not contain/);
  // whole word only
  expect(
    first([{ ...perro, example: ex('Los perros duermen en el sofá.') }]),
  ).toMatch(/does not contain/);
});

test('matching is case-insensitive and strips punctuation', () => {
  expect(
    validateWords(
      [{ ...perro, example: ex('¿Dónde está mi Perro, por favor?') }],
      {},
    ),
  ).toEqual([]);
});

test('qué does not satisfy que', () => {
  const que: Word = {
    ...perro,
    id: 'que-conj',
    lemma: 'que',
    pos: 'conj',
    example: ex('¿Qué quieres comer hoy con nosotros?'),
  };
  const { gender: _g, article: _a, forms: _f, ...clean } = que;
  expect(first([clean])).toMatch(/^que-conj: .*does not contain/);
  expect(
    validateWords(
      [{ ...clean, example: ex('Dice que vendrá mañana a casa.') }],
      {},
    ),
  ).toEqual([]);
});

test('example length must be 5 to 12 words', () => {
  expect(first([{ ...perro, example: ex('Mi perro duerme mucho.') }])).toMatch(
    /^perro-n: .*5/,
  );
  expect(
    first([
      {
        ...perro,
        example: ex(
          'Mi perro duerme en el sofá de la casa de mis abuelos hoy.',
        ),
      },
    ]),
  ).toMatch(/^perro-n: .*12/);
  expect(
    validateWords(
      [{ ...perro, example: ex('Mi perro duerme en el sofá.') }],
      {},
    ),
  ).toEqual([]);
});

describe('formOf', () => {
  const ir: Word = {
    ...perro,
    id: 'ir-v',
    lemma: 'ir',
    pos: 'verb',
    freqRank: 10,
    example: ex('Quiero ir al cine con vosotros.'),
  };
  const { gender: _g, article: _a, forms: _f, ...irBase } = ir;
  const fue = {
    ...irBase,
    id: 'fue-form',
    lemma: 'fue',
    freqRank: 11,
    formOf: {
      lemmaIds: ['ir-v'],
      description: '3rd person singular preterite',
    },
    example: ex('Ayer él fue al cine con nosotros.'),
  };
  test('valid when the target exists and the example has the form', () => {
    expect(validateWords([irBase, fue], {})).toEqual([]);
  });
  test('missing target is rejected', () => {
    expect(validateWords([fue], {})[0]).toMatch(/^fue-form: formOf .*ir-v/);
  });
  test('target check can be skipped', () => {
    expect(validateWords([fue], {}, { checkFormOfTargets: false })).toEqual([]);
  });
  test('example must contain the form', () => {
    expect(
      first([
        irBase,
        { ...fue, example: ex('Ayer él caminó al cine con nosotros.') },
      ]),
    ).toMatch(/^fue-form: .*does not contain/);
  });
});
