import { expect, test } from 'vitest';
import type { Word } from '../schema.ts';
import { reviewTable } from './review.ts';

const perro: Word = {
  id: 'perro-n',
  lemma: 'perro',
  pos: 'noun',
  gender: 'm',
  article: 'el',
  forms: { fem: 'perra', plural: 'perros' },
  en: ['dog', 'hound'],
  cefr: 'A1',
  topics: ['animals'],
  freqRank: 7,
  example: { es: 'Mi perro | duerme.', en: 'My dog sleeps.' },
  variant: 'es-ES',
  dataVersion: 1,
};

test('the review table has a forms column', () => {
  const { forms: _f, ...ser } = { ...perro, id: 'ser-v', pos: 'verb' as const };
  expect(reviewTable([perro, ser])).toEqual([
    '| Rank | Id | EN | Forms | CEFR | Topics | Example (ES) | Example (EN) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    '| 7 | perro-n | dog; hound | f. perra; pl. perros | A1 | animals | Mi perro \\| duerme. | My dog sleeps. |',
    '| 7 | ser-v | dog; hound |  | A1 | animals | Mi perro \\| duerme. | My dog sleeps. |',
  ]);
});
