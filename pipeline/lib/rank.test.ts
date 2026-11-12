import { expect, test } from 'vitest';
import { buildLexicon } from './kaikki.ts';
import { creditCounts, rankLemmas, uncreditedForms } from './rank.ts';
import { FIXTURE } from './kaikki.fixture.ts';

test('a headword keeps its full count; a pure form splits it', async () => {
  const lex = await buildLexicon(FIXTURE);
  const credits = creditCounts(
    [
      { form: 'como', count: 100 },
      { form: 'fue', count: 50 },
      { form: 'agua', count: 10 },
      { form: 'xyz', count: 99 },
    ],
    lex,
  );
  expect(credits.get('como')).toBe(100);
  expect(credits.get('comer') ?? 0).toBe(0);
  expect(credits.get('ser')).toBe(25);
  expect(credits.get('ir')).toBe(25);
  expect(credits.get('agua')).toBe(10);
  expect(credits.has('xyz')).toBe(false);
});

test('rankLemmas sorts by count then lemma and numbers from 1', async () => {
  const lex = await buildLexicon(FIXTURE);
  const credits = new Map([
    ['ser', 25],
    ['ir', 25],
    ['como', 100],
    ['agua', 1],
  ]);
  const ranked = rankLemmas(credits, lex, 3);
  expect(ranked.map((r) => [r.lemma, r.count, r.rank])).toEqual([
    ['como', 100, 1],
    ['ir', 25, 2],
    ['ser', 25, 3],
  ]);
  expect(ranked[0]).toMatchObject({ pos: ['adv'], glosses: { adv: ['how'] } });
});

test('uncreditedForms lists top forms that credit no headword and are not ignored', async () => {
  const lex = await buildLexicon(FIXTURE);
  const freq = [
    { form: 'como', count: 100 },
    { form: 'the', count: 90 },
    { form: 'fue', count: 80 },
    { form: 'john', count: 70 },
    { form: 'perros', count: 60 },
    { form: 'xyz', count: 50 },
  ];
  expect(uncreditedForms(freq, lex, 5, ['john'])).toEqual(['the']);
  expect(uncreditedForms(freq, lex, 6, ['john', 'the'])).toEqual(['xyz']);
});
