import 'fake-indexeddb/auto';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import ReviewScreen from './ReviewScreen';
import { AppDataProvider } from '../../app/AppDataProvider';
import type { AppData } from '../../app/appData';
import { loadDailySession } from '../../db/dailySession';
import { cardIdOf } from '../../domain/ids';
import { liveEvents } from '../../domain/replay';
import { testAppData } from '../../test/appData';

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  actual: undefined as unknown,
}));
vi.mock('../../db/dailySession', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../db/dailySession')>();
  mocks.actual = actual.loadDailySession;
  return { ...actual, loadDailySession: mocks.load };
});
const actual = () => mocks.actual as typeof loadDailySession;

beforeEach(() => {
  mocks.load.mockReset();
  mocks.load.mockImplementation(actual());
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderReview(data: AppData) {
  return render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={['/review']}>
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
const button = (name: string) => screen.getByRole('button', { name });
const reviewedCards = async (data: AppData) =>
  (await data.db.events.toArray())
    .filter((e) => e.kind === 'review')
    .map((e) => e.cardId)
    .sort();
const esEn = (data: AppData, i: number) => cardIdOf(data.words[i]!.id, 'es-en');
const settle = () => act(() => new Promise((r) => setTimeout(r, 50)));

it('a reload superseded by a visibility reload does not re-show the graded card (Review Focus 1)', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');

  // Hold the next two loads: the post-grade reload A and the visibility reload B.
  const releases: (() => void)[] = [];
  const held: typeof loadDailySession = async (...args) => {
    await new Promise<void>((r) => releases.push(r));
    return actual()(...args);
  };
  mocks.load.mockImplementationOnce(held).mockImplementationOnce(held);

  fireEvent.click(button('Knew it'));
  await waitFor(() => expect(releases).toHaveLength(1));
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await waitFor(() => expect(releases).toHaveLength(2));

  // A lands first and is dropped: the screen must wait for B, not show the old queue.
  releases[0]!();
  await settle();
  releases[1]!();
  await showing('palabra2');

  fireEvent.click(button('Knew it'));
  await showing('palabra3');
  expect(await reviewedCards(data)).toEqual(
    [esEn(data, 0), esEn(data, 1)].sort(),
  );
});

it('a saved grade whose reload fails shows no save banner and is not graded twice', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');

  mocks.load.mockRejectedValueOnce(new Error('read failed'));
  fireEvent.click(button('Knew it'));
  await waitFor(async () => expect(await reviewedCards(data)).toHaveLength(1));
  await settle();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(within(front()).queryByText('palabra1')).toBeNull();

  fireEvent.click(button('Knew it'));
  await waitFor(async () => expect(await reviewedCards(data)).toHaveLength(2));
  await settle();
  expect(await reviewedCards(data)).toEqual(
    [esEn(data, 0), esEn(data, 1)].sort(),
  );
  expect(screen.queryByRole('alert')).toBeNull();
});

it('a saved undo whose reload fails shows no save banner and invites no second undo', async () => {
  const data = await testAppData();
  renderReview(data);
  await showing('palabra1');
  fireEvent.click(button('Knew it'));
  await showing('palabra2');
  await waitFor(() => expect(button('Undo last grade')).toBeEnabled());

  mocks.load.mockRejectedValueOnce(new Error('read failed'));
  fireEvent.click(button('Undo last grade'));
  await waitFor(async () =>
    expect(liveEvents(await data.db.events.toArray())).toHaveLength(0),
  );
  await settle();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(button('Undo last grade')).toBeDisabled();
});
