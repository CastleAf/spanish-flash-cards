import { describe, expect, test } from 'vitest';
import type { BatchItem } from './batches.ts';
import { buildWords, checkIdStability, chunkWords } from './build.ts';
import type { Enrichment, Word } from '../schema.ts';

const item = (
  id: string,
  count: number,
  over: Partial<BatchItem> = {},
): BatchItem => ({
  id,
  lemma: id.replace(/-[a-z]+$/, ''),
  posCandidates: ['verb'],
  glosses: {},
  count,
  inflections: [],
  ...over,
});
const enrich = (id: string, over: Partial<Enrichment> = {}): Enrichment => ({
  id,
  en: ['x'],
  cefr: 'A1',
  topics: ['function-words'],
  example: { es: 'uno dos tres cuatro cinco', en: 'one' },
  ...over,
});
const word = (id: string, freqRank: number, formOf?: string[]) =>
  ({
    id,
    freqRank,
    ...(formOf ? { formOf: { lemmaIds: formOf, description: 'd' } } : {}),
  }) as Word;

describe('buildWords', () => {
  test('freqRank orders by count then id; formOf words rank by their own count', () => {
    const items = [
      item('b-v', 10),
      item('a-v', 10),
      item('c-v', 5),
      item('x-form', 7, { formOf: { lemmaIds: ['c-v'], description: 'd' } }),
    ];
    const { words, errors } = buildWords(
      items,
      items.map((i) => enrich(i.id)),
    );
    expect(errors).toEqual([]);
    expect(words.map((w) => [w.id, w.freqRank])).toEqual([
      ['a-v', 1],
      ['b-v', 2],
      ['x-form', 3],
      ['c-v', 4],
    ]);
  });

  test('the enrichment can override pos, and the id follows it', () => {
    const items = [
      item('perro-n', 1, {
        lemma: 'perro',
        posCandidates: ['noun', 'adj'],
        gender: 'm',
      }),
    ];
    const { words, inflectionsById } = buildWords(items, [
      enrich('perro-n', { pos: 'adj', article: 'el' }),
    ]);
    expect(words[0]).toMatchObject({ id: 'perro-adj', pos: 'adj' });
    expect(words[0]!.gender).toBeUndefined();
    expect(words[0]!.article).toBeUndefined();
    expect(inflectionsById).toHaveProperty('perro-adj');
  });

  test('nouns take gender from the item and article from the enrichment', () => {
    const items = [
      item('casa-n', 1, {
        lemma: 'casa',
        posCandidates: ['noun'],
        gender: 'f',
      }),
    ];
    const { words } = buildWords(items, [enrich('casa-n', { article: 'la' })]);
    expect(words[0]).toMatchObject({
      id: 'casa-n',
      gender: 'f',
      article: 'la',
      variant: 'es-ES',
      dataVersion: 1,
    });
  });

  test('a noun without a Wiktionary gender takes the enrichment gender; the item gender wins', () => {
    const items = [
      item('arte-n', 1, { lemma: 'arte', posCandidates: ['noun'] }),
      item('casa-n', 2, {
        lemma: 'casa',
        posCandidates: ['noun'],
        gender: 'f',
      }),
    ];
    const { words } = buildWords(items, [
      enrich('arte-n', { gender: 'm', article: 'el' }),
      enrich('casa-n', { gender: 'm', article: 'la' }),
    ]);
    expect(words.map((w) => w.gender)).toEqual(['f', 'm']);
  });

  test('gender from the enrichment is dropped for non-nouns', () => {
    const { words } = buildWords(
      [item('a-v', 1)],
      [enrich('a-v', { gender: 'm' })],
    );
    expect(words[0]!.gender).toBeUndefined();
  });

  test('forms follow the final POS and appear only on nouns and adjectives', () => {
    const items = [
      item('ser-v', 3, {
        lemma: 'ser',
        posCandidates: ['verb', 'noun'],
        formsByPos: { noun: { plural: 'seres' } },
      }),
      item('mano-n', 2, {
        lemma: 'mano',
        posCandidates: ['noun', 'adj'],
        gender: 'f',
        formsByPos: {
          noun: { plural: 'manos' },
          adj: { fem: 'mana', plural: 'manos' },
        },
      }),
      item('perro-n', 1, {
        lemma: 'perro',
        posCandidates: ['noun', 'adj'],
        formsByPos: { adj: { fem: 'perra' } },
      }),
      item('ante-prep', 0, {
        lemma: 'ante',
        posCandidates: ['prep', 'noun'],
        formsByPos: { prep: { fem: 'anta' } },
      }),
    ];
    const { words } = buildWords(items, [
      enrich('ser-v'),
      enrich('mano-n', { article: 'la' }),
      enrich('perro-n', { pos: 'adj' }),
      enrich('ante-prep'),
    ]);
    const formsOf = Object.fromEntries(words.map((w) => [w.id, w.forms]));
    expect(formsOf).toEqual({
      'ser-v': undefined,
      'mano-n': { plural: 'manos' },
      'perro-adj': { fem: 'perra' },
      'ante-prep': undefined,
    });
  });

  test('irregular-form ids stay <form>-form', () => {
    const items = [
      item('fue-form', 1, {
        lemma: 'fue',
        formOf: { lemmaIds: ['ir-v'], description: 'd' },
        inflections: ['fue'],
      }),
    ];
    const { words, inflectionsById } = buildWords(items, [enrich('fue-form')]);
    expect(words[0]!.id).toBe('fue-form');
    expect(inflectionsById['fue-form']).toEqual(['fue']);
  });

  test('a missing enrichment is reported, not thrown', () => {
    const { words, errors } = buildWords(
      [item('a-v', 1), item('b-v', 2)],
      [enrich('a-v')],
    );
    expect(words.map((w) => w.id)).toEqual(['a-v']);
    expect(errors).toEqual(['b-v: no enrichment']);
  });

  test('an enrichment with no batch item is reported', () => {
    const { errors } = buildWords(
      [item('a-v', 1)],
      [enrich('a-v'), enrich('zzz-v')],
    );
    expect(errors).toEqual(['zzz-v: enrichment has no matching batch item']);
  });
});

describe('chunkWords', () => {
  test('a chunk holds N lemmas plus the formOf words of those lemmas', () => {
    const words = [
      word('a-v', 1),
      word('b-n', 2),
      word('x-form', 3, ['c-v']),
      word('c-v', 4),
    ];
    const chunks = chunkWords(words, 2);
    expect(chunks.map((c) => [c.file, c.words.map((w) => w.id)])).toEqual([
      ['words-0001-0002.json', ['a-v', 'b-n']],
      ['words-0003-0004.json', ['x-form', 'c-v']],
    ]);
  });

  test('default chunk is words-0001-1000.json', () => {
    expect(chunkWords([word('a-v', 1)])[0]!.file).toBe('words-0001-1000.json');
  });
});

test('a dropped id fails unless retired', () => {
  expect(checkIdStability(['a-n', 'b-v'], ['a-n'], [])).toEqual([
    'b-v: missing from the new build and not in data/curated/retired.json',
  ]);
  expect(checkIdStability(['a-n', 'b-v'], ['a-n'], ['b-v'])).toEqual([]);
});

test('a retired id cannot come back', () => {
  expect(checkIdStability(['a-n'], ['a-n', 'b-v'], ['b-v'])).toEqual([
    'b-v: listed in data/curated/retired.json but present in the new build',
  ]);
});
