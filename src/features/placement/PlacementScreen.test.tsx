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
import { liveEvents } from '../../domain/replay';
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
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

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

it('undo after Don’t know steps back and writes nothing', async () => {
  const data = await testAppData({ words: someWords(3) });
  renderPlacement(data);
  await showing('palabra1');
  fireEvent.click(button(/I know it/));
  await showing('palabra2');
  fireEvent.click(button(/Don't know/));
  await showing('palabra3');
  const before = await events(data);
  expect(before.length).toBeGreaterThan(0);
  fireEvent.click(button('Undo last answer'));
  await showing('palabra2');
  expect(await events(data)).toEqual(before);
  expect(before.some((e) => e.kind === 'undo')).toBe(false);
});

it('walks back through I know it, Don’t know, I know it', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 12, 10, 0, 0));
  const data = await testAppData({ words: someWords(4) });
  renderPlacement(data);
  const tick = () => vi.setSystemTime(new Date(Date.now() + 1000));
  const live = async () =>
    liveEvents(await events(data)).filter((e) => e.kind === 'mark-known');
  const liveWords = async () =>
    [...new Set((await live()).map((e) => e.cardId.split(':')[0]))].sort();
  await showing('palabra1');
  fireEvent.click(button(/I know it/));
  await showing('palabra2');
  tick();
  fireEvent.click(button(/Don't know/));
  await showing('palabra3');
  tick();
  fireEvent.click(button(/I know it/));
  await showing('palabra4');
  const [a, , c] = data.words.map((w) => w.id);
  expect(await liveWords()).toEqual([a, c].sort());
  const total = (await events(data)).length;

  tick();
  fireEvent.click(button('Undo last answer'));
  await showing('palabra3');
  expect(await liveWords()).toEqual([a]);
  const afterFirst = await events(data);
  expect(afterFirst.length).toBeGreaterThan(total);

  fireEvent.click(button('Undo last answer'));
  await showing('palabra2');
  expect(await events(data)).toEqual(afterFirst);

  tick();
  fireEvent.click(button('Undo last answer'));
  await showing('palabra1');
  expect(await live()).toHaveLength(0);
  expect(button('Undo last answer')).toBeDisabled();
});

it('shows the end panel with the count, and the empty message when no words are left', async () => {
  const data = await testAppData({ words: someWords(2) });
  const view = renderPlacement(data);
  await showing('palabra1');
  fireEvent.click(button(/I know it/));
  await showing('palabra2');
  fireEvent.click(button(/Don't know/));
  expect(await screen.findByText('Marked 1 word as known.')).toBeVisible();
  // A <button> shrinks to its text in block flow; the footer one must fill the row.
  expect(
    screen.getAllByRole('button', { name: 'Back to today' }).at(-1),
  ).toHaveClass('w-full');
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

it('placement prefetches example clips too', async () => {
  const data = await testAppData({
    words: [
      makeWord('palabra1', 1, { audio: { word: 'w1.mp3', example: 'e1.mp3' } }),
      makeWord('palabra2', 2, { audio: { word: 'w2.mp3', example: 'e2.mp3' } }),
    ],
  });
  renderPlacement(data);
  await showing('palabra1');
  expect(data.player.prefetch).toHaveBeenCalledWith([
    '/audio/w1.mp3',
    '/audio/e1.mp3',
    '/audio/w2.mp3',
    '/audio/e2.mp3',
  ]);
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
