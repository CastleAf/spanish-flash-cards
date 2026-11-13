import 'fake-indexeddb/auto';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import PlacementScreen from './PlacementScreen';
import { AppDataProvider } from '../../app/AppDataProvider';
import type { AppData } from '../../app/appData';
import { gradeCard } from '../../db/actions';
import { cardIdOf } from '../../domain/ids';
import { testAppData } from '../../test/appData';
import { makeWord } from '../../test/fixtures';

function stubReducedMotion() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    })),
  );
}

function renderPlacement(data: AppData) {
  return render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={['/placement']}>
        <Routes>
          <Route path="/" element={<p>Today probe</p>} />
          <Route path="/placement" element={<PlacementScreen />} />
        </Routes>
      </MemoryRouter>
    </AppDataProvider>,
  );
}

const showing = (lemma: string) =>
  waitFor(() =>
    expect(
      within(screen.getByTestId('face-front')).getByText(lemma),
    ).toBeInTheDocument(),
  );
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const events = (data: AppData) => data.db.events.toArray();
const someWords = (n: number) =>
  Array.from({ length: n }, (_, i) => makeWord(`palabra${i + 1}`, i + 1));

beforeEach(stubReducedMotion);
afterEach(() => vi.unstubAllGlobals());

it('I know it marks both directions known; Don’t know writes nothing', async () => {
  const data = await testAppData({ words: someWords(3) });
  renderPlacement(data);
  await showing('palabra1');
  expect(screen.getByText('1 of 3')).toBeInTheDocument();
  fireEvent.click(button(/Don't know/));
  await showing('palabra2');
  expect(await events(data)).toHaveLength(0);
  fireEvent.click(button(/I know it/));
  await showing('palabra3');
  const logged = await events(data);
  expect(logged.length).toBeGreaterThan(0);
  expect(logged.every((e) => e.kind === 'mark-known')).toBe(true);
  expect(logged.every((e) => e.mode === 'placement')).toBe(true);
  const cards = (await data.db.cards.toArray()).map((c) => c.id).sort();
  expect(cards).toEqual(
    [
      cardIdOf(data.words[1]!.id, 'es-en'),
      cardIdOf(data.words[1]!.id, 'en-es'),
    ].sort(),
  );
});

it('undo after I know it removes the mark and shows that card again', async () => {
  const data = await testAppData({ words: someWords(3) });
  renderPlacement(data);
  await showing('palabra1');
  expect(button('Undo last answer')).toBeDisabled();
  fireEvent.click(button(/I know it/));
  await showing('palabra2');
  fireEvent.click(button('Undo last answer'));
  await showing('palabra1');
  await waitFor(async () =>
    expect((await events(data)).filter((e) => e.kind === 'undo')).toHaveLength(
      2,
    ),
  );
  expect((await data.db.cards.toArray()).some((c) => c.markedKnown)).toBe(
    false,
  );
  expect(screen.getByText('1 of 3')).toBeInTheDocument();
});

it('undo after Don’t know just steps back and writes nothing', async () => {
  const data = await testAppData({ words: someWords(3) });
  renderPlacement(data);
  await showing('palabra1');
  fireEvent.click(button(/Don't know/));
  await showing('palabra2');
  fireEvent.click(button('Undo last answer'));
  await showing('palabra1');
  expect(await events(data)).toHaveLength(0);
});

it('shows the end panel with the count, and the empty message when no words are left', async () => {
  const data = await testAppData({ words: someWords(2) });
  const view = renderPlacement(data);
  await showing('palabra1');
  fireEvent.click(button(/I know it/));
  await showing('palabra2');
  fireEvent.click(button(/Don't know/));
  expect(await screen.findByText('Marked 1 word as known.')).toBeVisible();
  fireEvent.click(
    screen.getAllByRole('button', { name: 'Back to today' }).at(-1)!,
  );
  expect(await screen.findByText('Today probe')).toBeInTheDocument();
  view.unmount();

  const done = await testAppData({ words: someWords(1) });
  await gradeCard(
    done.ctx,
    {
      wordId: done.words[0]!.id,
      direction: 'es-en',
      rating: 'good',
      mode: 'daily',
      answerMs: 0,
    },
    new Date(),
  );
  renderPlacement(done);
  expect(
    await screen.findByText('Every word has been seen already.'),
  ).toBeVisible();
  expect(screen.getAllByRole('button', { name: 'Back to today' })).toHaveLength(
    2,
  );
});

it('up swipe and the Easy path do not exist here', async () => {
  const data = await testAppData({ words: someWords(3) });
  renderPlacement(data);
  await showing('palabra1');
  expect(screen.queryByRole('button', { name: /Easy/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /already know/ })).toBeNull();
});

it('a double tap on I know it marks one word', async () => {
  const data = await testAppData({ words: someWords(3) });
  renderPlacement(data);
  await showing('palabra1');
  fireEvent.click(button(/I know it/));
  fireEvent.click(button(/I know it/));
  await showing('palabra2');
  const marks = await events(data);
  expect(new Set(marks.map((e) => e.cardId.split(':')[0])).size).toBe(1);
  expect(screen.getByText('2 of 3')).toBeInTheDocument();
});

it('autoplays each arriving card and prefetches the clips once', async () => {
  const data = await testAppData({
    words: [
      makeWord('palabra1', 1, { audio: { word: 'w1.mp3', example: 'e1.mp3' } }),
      makeWord('palabra2', 2, { audio: { word: 'w2.mp3', example: 'e2.mp3' } }),
    ],
    settings: { autoplay: true },
  });
  renderPlacement(data);
  await showing('palabra1');
  await waitFor(() => expect(data.player.play).toHaveBeenCalledTimes(1));
  fireEvent.click(button(/Don't know/));
  await showing('palabra2');
  await waitFor(() => expect(data.player.play).toHaveBeenCalledTimes(2));
  expect(data.player.prefetch).toHaveBeenCalledTimes(1);
});
