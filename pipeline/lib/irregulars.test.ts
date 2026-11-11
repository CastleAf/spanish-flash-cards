import { expect, test } from 'vitest';
import { buildLexicon } from './kaikki.ts';
import { irregularCandidates } from './irregulars.ts';
import { FIXTURE } from './kaikki.fixture.ts';

test('candidates are frequent non-headword verb forms of top lemmas', async () => {
  const lex = await buildLexicon(FIXTURE);
  const freq = [
    { form: 'fue', count: 50 },
    { form: 'como', count: 100 },
    { form: 'perros', count: 30 },
  ];
  expect(
    irregularCandidates(
      freq,
      lex,
      new Set(['ser', 'ir', 'comer', 'perro']),
      2000,
    ),
  ).toEqual([{ form: 'fue', count: 50, lemmas: ['ir', 'ser'] }]);
});
