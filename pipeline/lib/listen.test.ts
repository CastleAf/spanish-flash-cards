import { expect, test } from 'vitest';
import type { Word } from '../schema.ts';
import { listenPageHtml, selectAudioReview } from './listen.ts';
import { mulberry32 } from './random.ts';

const count = (s: string, sub: string) => s.split(sub).length - 1;

const word = (
  lemma: string,
  freqRank: number,
  over: Partial<Word> = {},
): Word => ({
  id: `${lemma}-x`,
  lemma,
  pos: 'noun',
  en: ['x'],
  cefr: 'A1',
  topics: ['function-words'],
  freqRank,
  example: { es: `Ejemplo de ${lemma} aquí.`, en: 'x' },
  audio: { word: `${lemma}.mp3`, example: `ex-${lemma}.mp3` },
  variant: 'es-ES',
  dataVersion: 1,
  ...over,
});
const formOf = { lemmaIds: ['ser-v'], description: 'x' };
const fixture = [
  word('a', 1),
  word('fue', 2, { formOf }),
  word('estuvo', 3, { formOf }),
  word('corazón', 4),
  word('kilo', 5),
  word('perro', 6, {
    example: { es: 'Ejemplo de a aquí.', en: 'x' },
    audio: { word: 'perro.mp3', example: 'ex-a.mp3' },
  }),
];

test('listenPageHtml renders one audio element per src and escapes text', () => {
  const html = listenPageHtml({
    title: 't',
    columns: ['v1', 'v2'],
    rows: [{ label: 'l', text: 'a < b & "c"', srcs: ['1.mp3', '2.mp3'] }],
    flaggable: false,
  });
  expect(html).toContain('a &lt; b &amp; &quot;c&quot;');
  expect(count(html, '<audio controls preload="none" src="')).toBe(2);
  expect(html).toContain('<html lang="en">');
  expect(html).toMatch(/lang="es"[^>]*>a &lt; b/);
});

test('listenPageHtml adds flag buttons and a copy box only when flaggable', () => {
  const rows = [
    { label: 'l', text: 'uno', srcs: ['1.mp3'] },
    { label: 'l', text: 'dos', srcs: ['2.mp3'] },
  ];
  const on = listenPageHtml({
    title: 't',
    columns: ['c'],
    rows,
    flaggable: true,
  });
  const off = listenPageHtml({
    title: 't',
    columns: ['c'],
    rows,
    flaggable: false,
  });
  expect(count(on, '<button')).toBe(2);
  expect(count(on, '<textarea')).toBe(1);
  expect(count(off, '<button')).toBe(0);
  expect(count(off, '<textarea')).toBe(0);
});

test('selectAudioReview applies the risk rules in order without duplicates', () => {
  const picked = selectAudioReview(fixture, () => 0);
  expect(picked.map((c) => [c.text, c.reason])).toEqual([
    ['a', 'short'],
    ['fue', 'short'],
    ['corazón', 'ends in -ón'],
    ['kilo', 'k/w/y+consonant'],
    ['estuvo', 'sample'],
    ['perro', 'sample'],
    ['Ejemplo de a aquí.', 'example sample'],
    ['Ejemplo de fue aquí.', 'example sample'],
    ['Ejemplo de estuvo aquí.', 'example sample'],
    ['Ejemplo de corazón aquí.', 'example sample'],
    ['Ejemplo de kilo aquí.', 'example sample'],
  ]);
  expect(picked[0]!.file).toBe('a.mp3');
  expect(picked[6]!.file).toBe('ex-a.mp3');
  const texts = picked.map((c) => c.text);
  expect(new Set(texts).size).toBe(texts.length);
});

test('selectAudioReview samples with the given rand', () => {
  const rulesOnly = selectAudioReview(fixture, () => 0.99).map((c) => c.text);
  expect(rulesOnly).toEqual(['a', 'fue', 'corazón', 'kilo']);
  expect(selectAudioReview(fixture, mulberry32(20261112))).toEqual(
    selectAudioReview(fixture, mulberry32(20261112)),
  );
});
