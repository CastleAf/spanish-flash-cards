import 'fake-indexeddb/auto';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppDataProvider } from '../../app/AppDataProvider';
import { loadTodaySummary, type TodaySummary } from '../../db/dailySession';
import { testAppData } from '../../test/appData';
import TodayScreen from './TodayScreen';

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  actual: undefined as unknown,
}));
vi.mock('../../db/dailySession', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../db/dailySession')>();
  mocks.actual = actual.loadTodaySummary;
  mocks.load.mockImplementation(actual.loadTodaySummary);
  return { ...actual, loadTodaySummary: mocks.load };
});

function renderToday(data: Awaited<ReturnType<typeof testAppData>>) {
  return render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter>
        <TodayScreen />
      </MemoryRouter>
    </AppDataProvider>,
  );
}

beforeEach(() => {
  mocks.load.mockReset();
  mocks.load.mockImplementation(mocks.actual as typeof loadTodaySummary);
});

it('keeps the newer result when an older overlapping load resolves last', async () => {
  const today = await testAppData();
  const done = await testAppData({ settings: { newPerDay: 0 } });
  const todaySummary = await loadTodaySummary(
    today.db,
    today.words,
    new Date(),
  );
  const doneSummary = await loadTodaySummary(done.db, done.words, new Date());
  const actual = mocks.actual as typeof loadTodaySummary;
  mocks.load.mockClear();
  let resolveFirst!: (s: TodaySummary) => void;
  let resolveSecond!: (s: TodaySummary) => void;
  mocks.load
    .mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)))
    .mockImplementationOnce(() => new Promise((r) => (resolveSecond = r)))
    .mockImplementation(actual);

  renderToday(today);
  await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(1));
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));

  await act(async () => resolveSecond(doneSummary));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Done for today' }),
  ).toBeInTheDocument();
  await act(async () => resolveFirst(todaySummary));
  expect(
    screen.getByRole('heading', { level: 1, name: 'Done for today' }),
  ).toBeInTheDocument();
});

it('shows a message when the load rejects, and Retry recovers', async () => {
  const data = await testAppData();
  const actual = mocks.actual as typeof loadTodaySummary;
  mocks.load.mockRejectedValueOnce(new Error('idb')).mockImplementation(actual);
  renderToday(data);
  expect(
    await screen.findByText("Couldn't load today's cards."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Today' }),
  ).toBeInTheDocument();
});
