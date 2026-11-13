import 'fake-indexeddb/auto';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import TodayScreen from './TodayScreen';
import { AppRoutes } from '../../app/App';
import { AppDataProvider } from '../../app/AppDataProvider';
import type { AppData } from '../../app/appData';
import { gradeCard } from '../../db/actions';
import { testAppData } from '../../test/appData';

const platform = vi.hoisted(() => ({ ios: false, standalone: false }));
vi.mock('../../app/install', async (orig) => ({
  ...(await orig<typeof import('../../app/install')>()),
  isIosSafari: () => platform.ios,
  isStandalone: () => platform.standalone,
}));

function renderApp(open: () => Promise<AppData>) {
  return render(
    <AppDataProvider open={open}>
      <MemoryRouter>
        <AppRoutes />
      </MemoryRouter>
    </AppDataProvider>,
  );
}

it('shows the three counts and Start review with fresh progress', async () => {
  const data = await testAppData();
  renderApp(() => Promise.resolve(data));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Today' }),
  ).toBeInTheDocument();
  expect(screen.getByText('10')).toBeInTheDocument();
  expect(screen.getByText('new words')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Start review/ })).toBeEnabled();
});

it('shows Done with stats and the tomorrow line when nothing is left', async () => {
  const data = await testAppData({ settings: { newPerDay: 0 } });
  renderApp(() => Promise.resolve(data));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Done for today' }),
  ).toBeInTheDocument();
  expect(screen.getByText('–')).toBeInTheDocument();
  expect(screen.getByText('Tomorrow: 0 reviews and 0 new')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /Start review/ }),
  ).not.toBeInTheDocument();
});

it('Start review plays the first ES→EN word synchronously when autoplay is on', async () => {
  const data = await testAppData();
  renderApp(() => Promise.resolve(data));
  fireEvent.click(await screen.findByRole('button', { name: /Start review/ }));
  expect(data.player.play).toHaveBeenCalledTimes(1);
  expect(data.player.play).toHaveBeenCalledWith('/audio/w1.mp3');
});

it('Retry recovers after a failed first load', async () => {
  const data = await testAppData();
  const open = vi
    .fn<() => Promise<AppData>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(data);
  renderApp(open);
  expect(
    await screen.findByText(
      "Couldn't load the word list. Check your connection and try again.",
    ),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() =>
    expect(
      screen.getByRole('heading', { level: 1, name: 'Today' }),
    ).toBeInTheDocument(),
  );
});

it('with autoplay off, Start review does not play and navigates without state', async () => {
  const data = await testAppData({ settings: { autoplay: false } });
  function ReviewProbe() {
    return <p data-testid="state">{JSON.stringify(useLocation().state)}</p>;
  }
  render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<TodayScreen />} />
          <Route path="/review" element={<ReviewProbe />} />
        </Routes>
      </MemoryRouter>
    </AppDataProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /Start review/ }));
  expect((await screen.findByTestId('state')).textContent).toBe('null');
  expect(data.player.play).not.toHaveBeenCalled();
});

it('Start review unlocks audio inside the tap, before playing the first ES→EN word', async () => {
  const data = await testAppData();
  renderApp(() => Promise.resolve(data));
  fireEvent.click(await screen.findByRole('button', { name: /Start review/ }));
  expect(data.player.unlock).toHaveBeenCalledTimes(1);
  expect(data.player.unlock).toHaveBeenCalledBefore(
    vi.mocked(data.player.play),
  );
});

it('Start review unlocks audio even when the first card is EN→ES', async () => {
  const data = await testAppData();
  // An EN→ES review due today comes first.
  await gradeCard(
    data.ctx,
    {
      wordId: data.words[0]!.id,
      direction: 'en-es',
      rating: 'easy',
      mode: 'daily',
      answerMs: 0,
    },
    new Date(Date.now() - 60 * 86_400_000),
  );
  renderApp(() => Promise.resolve(data));
  fireEvent.click(await screen.findByRole('button', { name: /Start review/ }));
  expect(data.player.unlock).toHaveBeenCalledTimes(1);
  expect(data.player.play).not.toHaveBeenCalled();
});

it('Skip words I know unlocks audio inside the tap', async () => {
  const data = await testAppData();
  renderApp(() => Promise.resolve(data));
  fireEvent.click(
    await screen.findByRole('button', { name: 'Skip words I know' }),
  );
  expect(data.player.unlock).toHaveBeenCalledTimes(1);
});

it('with autoplay off, neither Start review nor Skip words I know unlocks audio', async () => {
  const data = await testAppData({ settings: { autoplay: false } });
  const { unmount } = renderApp(() => Promise.resolve(data));
  fireEvent.click(await screen.findByRole('button', { name: /Start review/ }));
  unmount();
  renderApp(() => Promise.resolve(data));
  fireEvent.click(
    await screen.findByRole('button', { name: 'Skip words I know' }),
  );
  expect(data.player.unlock).not.toHaveBeenCalled();
});

it("prefetches the first card's word and example clips once the summary loads", async () => {
  const data = await testAppData();
  renderApp(() => Promise.resolve(data));
  await screen.findByRole('button', { name: /Start review/ });
  expect(data.player.prefetch).toHaveBeenCalledWith([
    '/audio/w1.mp3',
    '/audio/e1.mp3',
  ]);
});

describe('install banner', () => {
  async function setup(ios: boolean, standalone = false) {
    platform.ios = ios;
    platform.standalone = standalone;
    const data = await testAppData();
    renderApp(() => Promise.resolve(data));
    await screen.findByRole('heading', { level: 1, name: 'Today' });
  }
  const BANNER = /Install the app for offline use/;

  beforeEach(() => localStorage.removeItem('sfc.installBannerHidden'));

  it('Today shows the install banner only in iOS Safari outside the app, and × hides it for good', async () => {
    await setup(false);
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
    cleanup();

    await setup(true, true);
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
    cleanup();

    await setup(true);
    expect(screen.getByText(BANNER)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hide install tip' }));
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
    expect(localStorage.getItem('sfc.installBannerHidden')).toBe('1');
    cleanup();

    await setup(true);
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
  });

  it('tapping the banner opens the install sheet', async () => {
    await setup(true);
    fireEvent.click(screen.getByText(BANNER));
    expect(
      screen.getByRole('dialog', { name: 'Add to your Home Screen' }),
    ).toBeInTheDocument();
  });

  it('shows the banner and the tab bar in the Done state too', async () => {
    platform.ios = true;
    platform.standalone = false;
    const data = await testAppData({ settings: { newPerDay: 0 } });
    renderApp(() => Promise.resolve(data));
    await screen.findByRole('heading', { level: 1, name: 'Done for today' });
    expect(screen.getByText(BANNER)).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Main' }),
    ).toBeInTheDocument();
  });
});
