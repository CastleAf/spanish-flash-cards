import { expect, test } from 'vitest';
import { buildLexicon } from './kaikki.ts';
import { irregularCandidates } from './irregulars.ts';
import { FIXTURE } from './kaikki.fixture.ts';

test('candidates are frequent verb forms of top lemmas, excluding the lemma itself', async () => {
  const lex = await buildLexicon([
    ...FIXTURE,
    {
      word: 'ser',
      pos: 'verb',
      lang_code: 'es',
      forms: [{ form: 'ser', tags: ['infinitive'] }],
      senses: [{ glosses: ['to be'] }],
    },
  ]);
  const freq = [
    { form: 'fue', count: 50 },
    { form: 'como', count: 100 },
    { form: 'perros', count: 30 },
    { form: 'ser', count: 80 },
  ];
  expect(
    irregularCandidates(
      freq,
      lex,
      new Set(['ser', 'ir', 'comer', 'perro']),
      2000,
    ),
  ).toEqual([
    { form: 'como', count: 100, lemmas: ['comer'] },
    { form: 'fue', count: 50, lemmas: ['ir', 'ser'] },
  ]);
});

test('only the top maxSurfaceRank forms are considered', async () => {
  const lex = await buildLexicon(FIXTURE);
  const freq = [
    { form: 'fue', count: 50 },
    { form: 'como', count: 100 },
  ];
  expect(
    irregularCandidates(freq, lex, new Set(['ser', 'ir', 'comer']), 1),
  ).toEqual([{ form: 'como', count: 100, lemmas: ['comer'] }]);
});
