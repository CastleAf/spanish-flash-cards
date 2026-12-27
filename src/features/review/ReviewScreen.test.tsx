import 'fake-indexeddb/auto';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import ReviewScreen from './ReviewScreen';
import { useDailySession } from './useDailySession';
import { AppDataProvider } from '../../app/AppDataProvider';
import type { AppData } from '../../app/appData';
import { gradeCard } from '../../db/actions';
import { cardIdOf } from '../../domain/ids';
import { liveEvents } from '../../domain/replay';
import { testAppData } from '../../test/appData';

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

function renderReview(data: AppData, state?: unknown) {
  return render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={[{ pathname: '/review', state }]}>
        <Routes>
          <Route path="/" element={<p>Today probe</p>} />
          <Route path="/review" element={<ReviewScreen />} />
        </Routes>
      </MemoryRouter>
    </AppDataProvider>,
  );
}

const front = () => screen.getByTestId('face-front');
const showing = (lemma: string) =>
  waitFor(() => expect(within(front()).getByText(lemma)).toBeInTheDocument());
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const events = (data: AppData) => data.db.events.toArray();
const reviews = async (data: AppData) =>
  (await events(data)).filter((e) => e.kind === 'review');
const esEn = (data: AppData, i: number) => cardIdOf(data.words[i]!.id, 'es-en');

beforeEach(() => {
  stubReducedMotion();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('Knew it grades good and shows the next card', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  expect(screen.getByText('1 of 10')).toBeInTheDocument();
  fireEvent.click(button('Knew it'));
  await showing('palabra2');
  const logged = await events(data);
  expect(logged).toHaveLength(1);
  expect(logged[0]).toMatchObject({
    kind: 'review',
    rating: 'good',
    cardId: esEn(data, 0),
    mode: 'daily',
  });
  expect(screen.getByText('2 of 10')).toBeInTheDocument();
});

it('Forgot on the front flips, records again, then Next card moves on without a second grade', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  fireEvent.click(button('Forgot'));
  expect(
    screen.getByText('Marked as forgotten. It comes back later today.'),
  ).toBeInTheDocument();
  expect(screen.getByTestId('face-back')).toHaveAttribute(
    'aria-hidden',
    'false',
  );
  await waitFor(() => expect(button('Next card')).toBeEnabled());
  const logged = await reviews(data);
  expect(logged).toHaveLength(1);
  expect(logged[0]).toMatchObject({ rating: 'again', cardId: esEn(data, 0) });

  fireEvent.click(button('Next card'));
  await showing('palabra2');
  expect(await reviews(data)).toHaveLength(1);
  expect(button('Knew it')).toBeInTheDocument();
});

it('Forgot on the back exits immediately', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  fireEvent.click(button('Reveal the answer'));
  expect(screen.getByTestId('face-back')).toHaveAttribute(
    'aria-hidden',
    'false',
  );
  fireEvent.click(button('Forgot'));
  expect(screen.queryByRole('button', { name: 'Next card' })).toBeNull();
  await showing('palabra2');
  const logged = await reviews(data);
  expect(logged).toHaveLength(1);
  expect(logged[0]).toMatchObject({ rating: 'again', cardId: esEn(data, 0) });
  expect(screen.getByTestId('face-back')).toHaveAttribute(
    'aria-hidden',
    'true',
  );
});

it('a double tap grades once and the next card is not graded (Review Focus 1)', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  const knew = button('Knew it');
  // One act scope: no re-render (so no `disabled`) between the two clicks.
  act(() => {
    knew.click();
    knew.click();
  });
  await showing('palabra2');
  const logged = await events(data);
  expect(logged).toHaveLength(1);
  expect(logged[0]!.cardId).toBe(esEn(data, 0));
});

it('the hook ignores a second action while one is in flight (Review Focus 1)', async () => {
  const data = await testAppData();
  const { result } = renderHook(() => useDailySession(), {
    wrapper: ({ children }) => (
      <AppDataProvider open={() => Promise.resolve(data)}>
        {children}
      </AppDataProvider>
    ),
  });
  await waitFor(() => expect(result.current.status).toBe('ready'));
  const { grade, knowIt, queue } = result.current;
  let outcomes: boolean[] = [];
  await act(async () => {
    outcomes = await Promise.all([
      grade(queue[0]!, 'good', 0),
      grade(queue[0]!, 'easy', 0),
      knowIt(queue[0]!),
    ]);
  });
  expect(outcomes).toEqual([true, false, false]);
  expect(await events(data)).toHaveLength(1);
  expect(result.current.queue[0]!.cardId).not.toBe(esEn(data, 0));
  expect(result.current.canUndo).toBe(true);
});

it('a tap during the exit animation is ignored, and a missing matchMedia counts as motion allowed (Review Focus 1)', async () => {
  vi.unstubAllGlobals(); // jsdom has no matchMedia: exits take 330 ms
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  fireEvent.click(button('Knew it'));
  await waitFor(async () => expect(await events(data)).toHaveLength(1));
  // The save is done but the card is still exiting.
  expect(within(front()).getByText('palabra1')).toBeInTheDocument();
  fireEvent.click(button('Easy'));
  fireEvent.click(button('Reveal the answer'));
  await showing('palabra2');
  const logged = await events(data);
  expect(logged).toHaveLength(1);
  expect(logged[0]).toMatchObject({ rating: 'good', cardId: esEn(data, 0) });
});

it('Undo is disabled at visit start and restores the previous card on its front', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  expect(button('Undo last grade')).toBeDisabled();
  fireEvent.click(button('Knew it'));
  await showing('palabra2');
  await waitFor(() => expect(button('Undo last grade')).toBeEnabled());
  fireEvent.click(button('Undo last grade'));
  await showing('palabra1');
  expect(liveEvents(await events(data))).toHaveLength(0);
  expect(within(front()).getByText('Tap to reveal')).toBeInTheDocument();
  expect(front()).toHaveAttribute('aria-hidden', 'false');
  expect(screen.getByText('1 of 10')).toBeInTheDocument();
  expect(button('Undo last grade')).toBeDisabled();
});

it('Undo after Forgot on the front restores the card unflipped with the grade row', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  fireEvent.click(button('Forgot'));
  await waitFor(() => expect(button('Next card')).toBeEnabled());
  fireEvent.click(button('Undo last grade'));
  await waitFor(() => expect(button('Knew it')).toBeInTheDocument());
  expect(within(front()).getByText('palabra1')).toBeInTheDocument();
  expect(front()).toHaveAttribute('aria-hidden', 'false');
  expect(liveEvents(await events(data))).toHaveLength(0);
});

it('"I already know this" appears only on new cards and marks both directions', async () => {
  const data = await testAppData();
  // A review card due today, so it comes first.
  const past = new Date(Date.now() - 60 * 86_400_000);
  await gradeCard(
    data.ctx,
    {
      wordId: data.words[29]!.id,
      direction: 'es-en',
      rating: 'easy',
      mode: 'daily',
      answerMs: 0,
    },
    past,
  );
  renderReview(data);
  await showing('palabra30');
  expect(screen.queryByRole('button', { name: 'I already know this' })).toBe(
    null,
  );
  fireEvent.click(button('Knew it'));
  await showing('palabra1');
  fireEvent.click(button('I already know this'));
  await showing('palabra2');
  const id = data.words[0]!.id;
  const cards = await data.db.cards.bulkGet([
    cardIdOf(id, 'es-en'),
    cardIdOf(id, 'en-es'),
  ]);
  expect(cards.map((c) => c?.markedKnown)).toEqual([true, true]);
  const marks = (await events(data)).filter((e) => e.kind === 'mark-known');
  expect(marks.map((e) => e.mode)).toEqual(['daily', 'daily']);
});

it('a rejected write shows the save banner and keeps the card', async () => {
  const data = await testAppData();
  data.ctx.pool.get = () => {
    throw new Error('scheduler gone');
  };
  renderReview(data);
  await showing('palabra1');
  fireEvent.click(button('Knew it'));
  expect(
    await screen.findByText("Couldn't save. Try again."),
  ).toBeInTheDocument();
  expect(within(front()).getByText('palabra1')).toBeInTheDocument();
  expect(screen.getByTestId('card-mover').style.opacity).not.toBe('0');
  expect(button('Knew it')).toBeEnabled();
  expect(await events(data)).toHaveLength(0);
});

it('the last card navigates to Today; an empty queue redirects', async () => {
  const one = await testAppData({ settings: { newPerDay: 1 } });
  const { unmount } = renderReview(one);
  await showing('palabra1');
  expect(screen.getByText('1 of 1')).toBeInTheDocument();
  fireEvent.click(button('Easy'));
  expect(await screen.findByText('Today probe')).toBeInTheDocument();
  unmount();

  const none = await testAppData({ settings: { newPerDay: 0 } });
  renderReview(none);
  expect(await screen.findByText('Today probe')).toBeInTheDocument();
});

it('reloads the queue when the page becomes visible after 04:00 (Review Focus 2)', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 12, 23, 0));
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  fireEvent.click(button('Knew it'));
  await showing('palabra2');
  expect(screen.getByText(/^2 of \d+$/)).toBeInTheDocument();

  vi.setSystemTime(new Date(2026, 10, 13, 4, 30));
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await screen.findByText(/^1 of \d+$/)).toBeInTheDocument();
});

it('review prefetches session clips on load and again after a visibility reload', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  await waitFor(() => expect(data.player.prefetch).toHaveBeenCalledTimes(1));
  // Grading changes the queue but must not prefetch again.
  fireEvent.click(button('Knew it'));
  await showing('palabra2');
  expect(data.player.prefetch).toHaveBeenCalledTimes(1);

  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => 'visible',
  });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await waitFor(() => expect(data.player.prefetch).toHaveBeenCalledTimes(2));
  expect(data.player.prefetch).toHaveBeenLastCalledWith(
    expect.arrayContaining(['/audio/w2.mp3', '/audio/e10.mp3']),
  );
  expect(data.player.prefetch).toHaveBeenLastCalledWith(
    expect.not.arrayContaining(['/audio/w1.mp3']),
  );
});

it('autoplay plays the ES→EN word on arrival but not the first card after Start', async () => {
  const fresh = await testAppData();
  const { unmount } = renderReview(fresh);
  await showing('palabra1');
  await waitFor(() =>
    expect(fresh.player.play).toHaveBeenCalledWith('/audio/w1.mp3'),
  );
  expect(fresh.player.prefetch).toHaveBeenCalledWith(
    expect.arrayContaining([
      '/audio/w1.mp3',
      '/audio/e1.mp3',
      '/audio/e10.mp3',
    ]),
  );
  unmount();

  const data = await testAppData();
  vi.mocked(data.player.play).mockRejectedValue(new Error('blocked'));
  renderReview(data, { autoplayed: true });
  await showing('palabra1');
  expect(data.player.play).not.toHaveBeenCalled();
  fireEvent.click(button('Knew it'));
  await showing('palabra2');
  await waitFor(() =>
    expect(data.player.play).toHaveBeenCalledWith('/audio/w2.mp3'),
  );
  expect(data.player.play).toHaveBeenCalledTimes(1);
});

it('with typing on, an EN→ES card is typed, and the answer schedules it', async () => {
  const data = await testAppData({
    settings: { typeInReview: true, newPerDay: 1 },
  });
  // Passed yesterday, so today introduces its EN→ES card.
  const yesterday = new Date(Date.now() - 86_400_000);
  await gradeCard(
    data.ctx,
    {
      wordId: data.words[0]!.id,
      direction: 'es-en',
      rating: 'easy',
      mode: 'daily',
      answerMs: 0,
    },
    yesterday,
  );
  renderReview(data);
  const input = await screen.findByLabelText('Your answer in Spanish');
  fireEvent.change(input, { target: { value: 'palabra1' } });
  fireEvent.click(button('Check'));
  expect(await screen.findByText('Correct.')).toBeInTheDocument();
  await waitFor(() => expect(button('Next card')).toBeEnabled());
  const card = await data.db.cards.get(cardIdOf(data.words[0]!.id, 'en-es'));
  expect(card?.passedAt).toBeDefined();
  expect((await reviews(data)).filter((e) => e.mode === 'typed')).toHaveLength(
    1,
  );
  fireEvent.click(button('Next card'));
  // The ES→EN card that follows is still swiped.
  await showing('palabra2');
});
