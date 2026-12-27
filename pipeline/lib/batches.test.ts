import { describe, expect, test } from 'vitest';
import { makeBatchItems, splitBatches, type BatchItem } from './batches.ts';
import type { RankedLemma } from './rank.ts';

const ranked = (
  lemma: string,
  rank: number,
  over: Partial<RankedLemma> = {},
): RankedLemma => ({
  lemma,
  count: 1000 - rank,
  rank,
  pos: ['noun'],
  formsByPos: {},
  inflections: [],
  glosses: {},
  ...over,
});

describe('makeBatchItems', () => {
  const lemmas = [
    ranked('perro', 1, {
      pos: ['noun', 'adj'],
      gender: 'm',
      inflections: ['perra'],
    }),
    ranked('ser', 2, { pos: ['verb'] }),
    ranked('gato', 3),
  ];
  const irregulars = [
    { form: 'fue', lemmas: ['ir', 'ser'], description: 'preterite', count: 50 },
  ];

  test('a gender override replaces the Wiktionary gender for that lemma', () => {
    const items = makeBatchItems(
      [ranked('médico', 1, { gender: 'mf' }), ranked('gato', 2)],
      [],
      2,
      [],
      [],
      [{ lemma: 'médico', gender: 'm' }],
    );
    expect(items[0]!.gender).toBe('m');
    expect(items[1]!.gender).toBeUndefined();
  });

  test('noFeminine drops the noun feminine, and nothing else', () => {
    const forms = { plural: 'destructores', fem: 'destructora' };
    const formsByPos = { noun: forms, adj: forms };
    const items = makeBatchItems(
      [
        ranked('destructor', 1, { formsByPos }),
        ranked('médico', 2, { formsByPos }),
      ],
      [],
      2,
      [],
      [],
      [],
      ['destructor'],
    );
    expect(items[0]!.formsByPos).toEqual({
      noun: { plural: 'destructores' },
      adj: forms,
    });
    expect(items[1]!.formsByPos).toEqual(formsByPos);
  });

  test('covers the top lemmaCount lemmas; id uses posCandidates[0]', () => {
    const items = makeBatchItems(lemmas, [], 2);
    expect(items.map((i) => i.id)).toEqual(['perro-n', 'ser-v']);
    expect(items[0]).toMatchObject({
      lemma: 'perro',
      posCandidates: ['noun', 'adj'],
      gender: 'm',
      count: 999,
      inflections: ['perra'],
    });
  });

  test('forms are carried per POS, and only when there are any', () => {
    const items = makeBatchItems(
      [
        ranked('ser', 1, {
          pos: ['verb', 'noun'],
          formsByPos: { noun: { plural: 'seres' } },
        }),
        ranked('de', 2, { pos: ['prep'] }),
      ],
      [],
      2,
    );
    expect(items[0]!.formsByPos).toEqual({ noun: { plural: 'seres' } });
    expect(items[1]).not.toHaveProperty('formsByPos');
  });

  test('excluded lemmas are skipped before taking lemmaCount, back-filling from lower ranks', () => {
    const items = makeBatchItems(lemmas, [], 2, ['ser']);
    expect(items.map((i) => i.id)).toEqual(['perro-n', 'gato-n']);
  });

  test('a ranked lemma spelled like an irregular form is dropped, with back-fill', () => {
    const withHomograph = [...lemmas, ranked('fue', 4), ranked('mesa', 5)];
    const items = makeBatchItems(withHomograph, irregulars, 4);
    expect(items.filter((i) => !i.formOf).map((i) => i.id)).toEqual([
      'perro-n',
      'ser-v',
      'gato-n',
      'mesa-n',
    ]);
  });

  test('a kept homograph survives the irregular-form rule; others are still dropped', () => {
    const withHomographs = [...lemmas, ranked('fue', 4), ranked('vino', 5)];
    const forms = [
      ...irregulars,
      { form: 'vino', lemmas: ['venir'], description: 'd', count: 9 },
    ];
    const items = makeBatchItems(withHomographs, forms, 5, [], ['vino']);
    expect(items.filter((i) => !i.formOf).map((i) => i.id)).toEqual([
      'perro-n',
      'ser-v',
      'gato-n',
      'vino-n',
    ]);
  });

  test('irregular items are <form>-form, formOf <lemma>-v, inflections [form]', () => {
    const items = makeBatchItems(lemmas, irregulars, 1);
    expect(items[1]).toMatchObject({
      id: 'fue-form',
      lemma: 'fue',
      posCandidates: ['verb'],
      count: 50,
      inflections: ['fue'],
      formOf: { lemmaIds: ['ir-v', 'ser-v'], description: 'preterite' },
    });
  });
});

test('splitBatches keeps rank order in batches of 200', () => {
  const items = Array.from(
    { length: 450 },
    (_, i) => ({ id: `w${i}` }) as BatchItem,
  );
  const batches = splitBatches(items);
  expect(batches.map((b) => b.length)).toEqual([200, 200, 50]);
  expect(batches[1]![0]!.id).toBe('w200');
});
