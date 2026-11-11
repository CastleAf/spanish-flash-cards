import { parseFrequencyList } from './frequency.ts';

test('parses, lowercases, keeps accents and drops junk', () => {
  const text =
    'de 900\nQue 500\nqué 300\nél 200\nel 400\n123 50\nabc1 10\nOK 5\n';
  expect(parseFrequencyList(text)).toEqual([
    { form: 'de', count: 900 },
    { form: 'que', count: 500 },
    { form: 'el', count: 400 },
    { form: 'qué', count: 300 },
    { form: 'él', count: 200 },
    { form: 'ok', count: 5 },
  ]);
});

test('sums forms that collide after lowercasing', () => {
  expect(parseFrequencyList('Casa 3\ncasa 4\n')).toEqual([
    { form: 'casa', count: 7 },
  ]);
});
