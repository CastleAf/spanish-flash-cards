import 'fake-indexeddb/auto';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { vi } from 'vitest';
import WordsScreen from './WordsScreen';
import { AppDataProvider } from '../../app/AppDataProvider';
import type { AppData } from '../../app/appData';
import { gradeCard, markWordKnown, setWordSuspended } from '../../db/actions';
import { makeCard, makeWord } from '../../test/fixtures';
import { testAppData } from '../../test/appData';

const NOW = new Date('2026-11-13T10:00:00Z');

const WORDS = [
  makeWord('agua', 1, {
    id: 'agua-n',
    article: 'el',
    cefr: 'A1',
    topics: ['food-drink'],
    en: ['water'],
  }),
  makeWord('canción', 2, {
    id: 'cancion-n',
    article: 'la',
    cefr: 'A2',
    topics: ['arts-culture'],
    en: ['song'],
  }),
  makeWord('cenar', 3, {
    id: 'cenar-v',
    pos: 'verb',
    cefr: 'A2',
    topics: ['food-drink'],
    en: ['to have dinner'],
  }),
  makeWord('leche', 4, {
    id: 'leche-n',
    article: 'la',
    cefr: 'A2',
    topics: ['food-drink'],
    en: ['milk'],
  }),
  makeWord('perro', 5, {
    id: 'perro-n',
    article: 'el',
    cefr: 'B1',
    topics: ['animals'],
    en: ['dog'],
  }),
];

function Probe() {
  const l = useLocation();
  return <p data-testid="loc">{l.pathname + l.search}</p>;
}

function renderWords(data: AppData, at = '/words') {
  return render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={[at]}>
        <WordsScreen />
        <Probe />
      </MemoryRouter>
    </AppDataProvider>,
  );
}

const rowNames = () =>
  screen
    .queryAllByRole('link')
    .filter((a) => a.getAttribute('href')?.startsWith('/words/'))
    .map((a) => a.querySelector('[lang="es"]')?.textContent?.trim());

async function seeded() {
  const data = await testAppData({ words: WORDS });
  await markWordKnown(data.ctx, 'agua-n', 'manual', NOW);
  await gradeCard(
    data.ctx,
    {
      wordId: 'cancion-n',
      direction: 'es-en',
      rating: 'good',
      mode: 'daily',
      answerMs: 1000,
    },
    NOW,
  );
  await setWordSuspended(data.ctx, 'cenar-v', true, NOW);
  return data;
}

afterEach(cleanup);

it('shows the known count, all words in frequency order, and status pills', async () => {
  renderWords(await seeded());
  expect(await screen.findByText('1 of 5 known')).toBeInTheDocument();
  expect(rowNames()).toEqual([
    'el agua',
    'la canción',
    'cenar',
    'la leche',
    'el perro',
  ]);
  const row = (name: string) => screen.getByText(name).closest('a')!;
  expect(within(row('agua')).getByText('Known')).toBeInTheDocument();
  expect(within(row('canción')).getByText('Learning')).toBeInTheDocument();
  expect(within(row('cenar')).getByText('Suspended')).toBeInTheDocument();
  expect(within(row('perro')).getByText('New')).toBeInTheDocument();
  expect(within(row('agua')).getByText('el')).toHaveClass('text-muted');
  expect(screen.getByText('agua').closest('[lang="es"]')).not.toBeNull();
});

it('search is accent-insensitive and updates the URL', async () => {
  renderWords(await seeded());
  await screen.findByText('1 of 5 known');
  fireEvent.change(screen.getByLabelText('Search words'), {
    target: { value: 'CANCION' },
  });
  await waitFor(() => expect(rowNames()).toEqual(['la canción']));
  expect(screen.getByTestId('loc').textContent).toBe('/words?q=CANCION');
});

it('status, level and topic filters combine; Leeches shows leech-tagged rows', async () => {
  const data = await seeded();
  const card = makeCard({
    wordId: 'perro-n',
    state: 2,
    dueAt: NOW,
    scheduledDays: 3,
  });
  await data.db.cards.put({ ...card, leech: true });
  renderWords(data);
  await screen.findByText('1 of 5 known');

  fireEvent.click(screen.getByRole('button', { name: 'Leeches' }));
  expect(rowNames()).toEqual(['el perro']);
  expect(screen.getByText('Leech')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'All' }));
  fireEvent.click(screen.getByRole('button', { name: 'Food & drink' }));
  expect(rowNames()).toEqual(['el agua', 'cenar', 'la leche']);

  fireEvent.change(screen.getByLabelText('Level'), { target: { value: 'A2' } });
  expect(rowNames()).toEqual(['cenar', 'la leche']);
  expect(screen.getByTestId('loc').textContent).toBe(
    '/words?topic=food-drink&level=A2',
  );

  fireEvent.click(screen.getByRole('button', { name: 'New' }));
  expect(rowNames()).toEqual(['la leche']);
  expect(screen.getByRole('button', { name: 'New' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

it('empty result shows "No words match." and Clear filters resets', async () => {
  renderWords(await seeded());
  await screen.findByText('1 of 5 known');
  fireEvent.change(screen.getByLabelText('Search words'), {
    target: { value: 'zzz' },
  });
  expect(await screen.findByText('No words match.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(rowNames()).toHaveLength(5);
  expect(screen.getByTestId('loc').textContent).toBe('/words');
  expect(screen.getByLabelText('Search words')).toHaveValue('');
});

it('a row links to the detail with the current params, and filters come back from the URL', async () => {
  renderWords(await seeded(), '/words?status=new&level=A2&topic=bogus&q=le');
  await screen.findByText('1 of 5 known');
  // Unknown topic is ignored; the rest apply.
  expect(rowNames()).toEqual(['la leche']);
  expect(screen.getByLabelText('Search words')).toHaveValue('le');
  expect(screen.getByLabelText('Level')).toHaveValue('A2');
  expect(screen.getByRole('button', { name: 'All topics' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByText('leche').closest('a')).toHaveAttribute(
    'href',
    '/words/leche-n?status=new&level=A2&topic=bogus&q=le',
  );
});

it('Retry recovers after a failed progress load', async () => {
  const data = await seeded();
  const spy = vi
    .spyOn(data.db.cards, 'toArray')
    .mockRejectedValueOnce(new Error('boom'));
  renderWords(data);
  expect(
    await screen.findByText("Couldn't load your progress."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('1 of 5 known')).toBeInTheDocument();
  spy.mockRestore();
});

it('renders 100 rows first, and more when the end of the list comes near', async () => {
  let nearEnd = () => {};
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
        nearEnd = () => cb([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  const many = Array.from({ length: 150 }, (_, i) =>
    makeWord(`palabra${i}`, i + 1),
  );
  renderWords(await testAppData({ words: many }));
  await screen.findByText('palabra0');
  expect(screen.queryByText('palabra100')).toBeNull();
  act(() => nearEnd());
  expect(screen.getByText('palabra149')).toBeInTheDocument();
  vi.unstubAllGlobals();
});
