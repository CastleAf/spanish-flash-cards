import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { vi } from 'vitest';
import { AppDataProvider } from '../../app/AppDataProvider';
import { TENSES } from '../../domain/conjugation';
import { testAppData } from '../../test/appData';
import { makeWord } from '../../test/fixtures';
import { TENSE_PAGES, TOPICS } from './content';
import Grammar from './Grammar';

const WORDS = [
  makeWord('haber', 1, { id: 'haber-v', pos: 'verb', en: ['to have'] }),
  makeWord('tener', 2, { id: 'tener-v', pos: 'verb', en: ['to have'] }),
  makeWord('perro', 3, { id: 'perro-n', en: ['dog'] }),
];
const FILE = readFileSync('public/data/verbs.json', 'utf8');

async function renderAt(path: string) {
  const data = await testAppData({ words: WORDS });
  render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/grammar/*" element={<Grammar />} />
        </Routes>
      </MemoryRouter>
    </AppDataProvider>,
  );
}

const fetchMock = vi.fn(() => Promise.resolve(new Response(FILE)));
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => vi.unstubAllGlobals());

// First: the file is kept once it has loaded.
test('a failed load can be retried', async () => {
  fetchMock.mockImplementationOnce(() => Promise.reject(new Error('offline')));
  await renderAt('/grammar');
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Grammar' }),
  ).toBeInTheDocument();
});

test('search finds a verb from a form and opens its table', async () => {
  await renderAt('/grammar');
  fireEvent.change(await screen.findByRole('searchbox'), {
    target: { value: 'tuve' },
  });
  fireEvent.click(await screen.findByRole('link', { name: /tener/ }));
  const rowTexts = (name: string) =>
    within(screen.getByRole('table', { name }))
      .getAllByRole('row')
      .map((row) => row.textContent);
  await screen.findByRole('heading', { level: 1, name: 'tener' });
  expect(rowTexts('Pretérito indefinido')).toEqual([
    'yotuve (irregular)',
    'tútuviste (irregular)',
    'él, ella, ustedtuvo (irregular)',
    'nosotrostuvimos (irregular)',
    'vosotrostuvisteis (irregular)',
    'ellos, ellas, ustedestuvieron (irregular)',
  ]);
  expect(rowTexts('Pretérito imperfecto')[0]).toBe('yotenía');
});

test.each([
  ...TOPICS.map((t) => [t.id, t.title]),
  ...TENSES.map((t) => [t.id, t.name]),
])('page %s', async (id, title) => {
  await renderAt(`/grammar/topics/${id}`);
  expect(
    await screen.findByRole('heading', { level: 1, name: title }),
  ).toBeInTheDocument();
  expect(screen.queryByText("This page doesn't exist.")).toBeNull();
});

test('every _ that opens Spanish text is closed', () => {
  const texts = [
    ...Object.values(TENSE_PAGES).flat(),
    ...TOPICS.flatMap((t) => t.sections),
  ].flatMap((s) => s.text ?? []);
  expect(texts.filter((t) => t.split('_').length % 2 === 0)).toEqual([]);
});

test('a drill checks answers and lists the misses', async () => {
  await renderAt('/grammar/drill?verb=tener&tense=presente');
  const forms: Record<string, string> = {
    yo: 'tengo',
    tú: 'tienes',
    'él, ella, usted': 'tiene',
    nosotros: 'tenemos',
    vosotros: 'tenéis',
    'ellos, ellas, ustedes': 'tienen',
  };
  for (let i = 0; i < 6; i++) {
    await screen.findByText(`${i + 1} of 6`);
    const person = Object.keys(forms).find((p) => screen.queryByText(p))!;
    if (person === 'yo')
      fireEvent.click(screen.getByRole('button', { name: "Don't know" }));
    else {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: forms[person] },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    }
    expect(screen.getByRole('status')).toHaveTextContent(
      person === 'yo' ? 'Not quite. The answer is:tengo' : 'Correct',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  }
  expect(
    screen.getByRole('heading', { name: '5 of 6 right' }),
  ).toBeInTheDocument();
  expect(screen.getByText('tengo')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Practice again' }));
  expect(screen.getByText('1 of 6')).toBeInTheDocument();
});
