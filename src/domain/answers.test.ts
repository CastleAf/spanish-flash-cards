// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeWord } from '../test/fixtures';
import { answerChoices, checkAnswer } from './answers';

const cancion = makeWord('canción', 1, { article: 'la', en: ['song'] });
const ano = makeWord('año', 2, { article: 'el', en: ['year'] });
const bueno = makeWord('bueno', 3, {
  pos: 'adj',
  forms: { fem: 'buena' },
  en: ['good', 'kind'],
});
const hermano = makeWord('hermano', 4, {
  article: 'el',
  forms: { fem: 'hermana' },
  en: ['brother'],
});
const artista = makeWord('artista', 5, { gender: 'mf', en: ['artist'] });
const ser = makeWord('ser', 6, { pos: 'verb', en: ['to be'] });
const estar = makeWord('estar', 7, { pos: 'verb', en: ['to be'] });
const words = [cancion, ano, bueno, hermano, artista, ser, estar];

describe('checkAnswer', () => {
  const lenient = { strictAccents: false, requireArticle: false };
  const check = (typed: string, word: typeof ser, settings = lenient) =>
    checkAnswer(typed, word, words, settings);

  it.each([
    ['canción', cancion, 'correct'],
    ['  La  CANCIÓN. ', cancion, 'correct'],
    ['cancio\u0301n', cancion, 'correct'], // decomposed accent
    ['cancion', cancion, 'accent'],
    ['el canción', cancion, 'wrong'],
    ['ano', ano, 'wrong'], // ñ is a letter, not an accent
    ['buena', bueno, 'correct'],
    ['hermana', hermano, 'wrong'], // that is "sister"
    ['la artista', artista, 'correct'],
    ['estar', ser, 'other'],
    ['tener', ser, 'wrong'],
  ] as const)('%s for %o → %s', (typed, word, verdict) =>
    expect(check(typed, word)).toBe(verdict),
  );

  it('the settings make accents and the article compulsory', () => {
    expect(check('cancion', cancion, { ...lenient, strictAccents: true })).toBe(
      'wrong',
    );
    const article = { ...lenient, requireArticle: true };
    expect(check('canción', cancion, article)).toBe('wrong');
    expect(check('la canción', cancion, article)).toBe('correct');
    expect(check('bueno', bueno, article)).toBe('correct');
  });
});

describe('answerChoices', () => {
  const pool = Array.from({ length: 12 }, (_, i) =>
    makeWord(`n${i}`, i + 10, {
      en: [`m${i % 6}`], // each meaning twice
      topics: [i < 8 ? 'animals' : 'home'],
    }),
  );
  it('offers the word and three of the same kind and topic, all with different meanings', () => {
    const word = pool[0]!;
    for (const r of [0, 0.5, 0.99]) {
      const options = answerChoices(word, [...words, ...pool], () => r);
      expect(options).toHaveLength(4);
      expect(options).toContain(word);
      expect(new Set(options.map((w) => w.en[0])).size).toBe(4);
      expect(options.every((w) => w.topics.includes('animals'))).toBe(true);
    }
  });
});
