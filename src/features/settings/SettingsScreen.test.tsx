import 'fake-indexeddb/auto';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { AppRoutes } from '../../app/App';
import type { AppData } from '../../app/appData';
import { AppDataProvider } from '../../app/AppDataProvider';
import { AppDataContext, type AppState } from '../../app/useAppData';
import { allClipUrls } from '../../audio/saveAll';
import { exportProgress, getLastExportAt } from '../../db/backup';
import { markWordKnown } from '../../db/actions';
import { getSettings } from '../../db/db';
import { THEME_STORAGE_KEY } from '../../design/theme';
import { testAppData } from '../../test/appData';
import SettingsScreen from './SettingsScreen';

function renderSettings(data: AppData) {
  return render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={['/settings']}>
        <SettingsScreen />
      </MemoryRouter>
    </AppDataProvider>,
  );
}

/** Renders with fully controlled provider state (audio save, storage). */
function renderWithState(data: AppData, over: Partial<AppState>) {
  const state: AppState = {
    ...data,
    updateSettings: vi.fn(() => Promise.resolve(data.settings)),
    storagePersisted: true,
    audioSave: { status: 'idle', saved: 0, total: 0 },
    startAudioSave: vi.fn(),
    cancelAudioSave: vi.fn(),
    ...over,
  };
  const view = render(
    <AppDataContext.Provider value={state}>
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>
    </AppDataContext.Provider>,
  );
  return { state, ...view };
}

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NOT_SAVED = "Couldn't save the setting.";
const AUTOPLAY = { name: 'Autoplay word audio' };

it('each study control saves and updates the provider; a failed save reverts', async () => {
  const data = await testAppData();
  renderSettings(data);
  expect(await screen.findByTestId('new-per-day')).toHaveTextContent('10');

  fireEvent.click(screen.getByLabelText('More new words'));
  await waitFor(() =>
    expect(screen.getByTestId('new-per-day')).toHaveTextContent('11'),
  );
  expect((await getSettings(data.db)).newPerDay).toBe(11);

  fireEvent.change(screen.getByLabelText('Max reviews per day'), {
    target: { value: '100' },
  });
  await waitFor(async () =>
    expect((await getSettings(data.db)).maxReviews).toBe(100),
  );
  fireEvent.change(screen.getByLabelText('Max reviews per day'), {
    target: { value: 'unlimited' },
  });
  await waitFor(async () =>
    expect((await getSettings(data.db)).maxReviews).toBeNull(),
  );

  const slider = screen.getByLabelText('Target retention');
  // dragging updates the shown value live without writing
  fireEvent.input(slider, { target: { value: '85' } });
  expect(screen.getByText('85%')).toBeInTheDocument();
  expect((await getSettings(data.db)).retention).toBe(0.9);
  fireEvent.change(slider, { target: { value: '85' } });
  await waitFor(async () =>
    expect((await getSettings(data.db)).retention).toBe(0.85),
  );

  const autoplay = screen.getByRole('switch', AUTOPLAY);
  expect(autoplay).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(autoplay);
  await waitFor(() =>
    expect(autoplay).toHaveAttribute('aria-checked', 'false'),
  );
  expect((await getSettings(data.db)).autoplay).toBe(false);

  // stepper limits
  cleanup();
  renderSettings(await testAppData({ settings: { newPerDay: 0 } }));
  expect(await screen.findByLabelText('Fewer new words')).toBeDisabled();
  cleanup();
  renderSettings(await testAppData({ settings: { newPerDay: 50 } }));
  expect(await screen.findByLabelText('More new words')).toBeDisabled();

  // a failed save shows the message and reverts the shown value
  cleanup();
  const bad = await testAppData();
  renderSettings(bad);
  await screen.findByTestId('new-per-day');
  vi.spyOn(bad.db, 'transaction').mockRejectedValue(new Error('disk'));
  fireEvent.click(screen.getByLabelText('More new words'));
  expect(await screen.findByText(NOT_SAVED)).toBeInTheDocument();
  expect(screen.getByTestId('new-per-day')).toHaveTextContent('10');
  fireEvent.input(screen.getByLabelText('Target retention'), {
    target: { value: '82' },
  });
  expect(screen.getByText('82%')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Target retention'), {
    target: { value: '82' },
  });
  await waitFor(() => expect(screen.getByText('90%')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('switch', AUTOPLAY));
  await waitFor(() =>
    expect(screen.getByRole('switch', AUTOPLAY)).toHaveAttribute(
      'aria-checked',
      'true',
    ),
  );
});

it('changing new words per day changes Today’s new-word count', async () => {
  const data = await testAppData();
  render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={['/settings']}>
        <AppRoutes />
      </MemoryRouter>
    </AppDataProvider>,
  );
  for (let i = 0; i < 5; i++) {
    fireEvent.click(await screen.findByLabelText('Fewer new words'));
    await waitFor(() =>
      expect(screen.getByTestId('new-per-day')).toHaveTextContent(
        String(9 - i),
      ),
    );
  }
  fireEvent.click(screen.getByRole('link', { name: 'Today' }));
  const label = await screen.findByText('new words');
  expect(label.previousElementSibling).toHaveTextContent('5');
});

it('theme segmented control applies at once', async () => {
  renderSettings(await testAppData());
  expect(await screen.findByRole('radio', { name: 'System' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
  expect(document.documentElement.dataset.theme).toBe('light');
});

it('export records Last export; a cancelled share records nothing', async () => {
  const data = await testAppData();
  await markWordKnown(data.ctx, 'palabra1', 'manual', new Date());
  renderSettings(data);
  expect(await screen.findByText(/Last export: never/)).toBeInTheDocument();

  const share = vi.fn(() =>
    Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })),
  );
  vi.stubGlobal('navigator', { ...navigator, share, canShare: () => true });
  fireEvent.click(screen.getByRole('button', { name: 'Export progress' }));
  await waitFor(() => expect(share).toHaveBeenCalledOnce());
  await act(() => Promise.resolve());
  expect(await getLastExportAt(data.db)).toBeNull();
  expect(screen.getByText(/Last export: never/)).toBeInTheDocument();
  expect(screen.queryByText(/Couldn't export/)).toBeNull();

  const ok = vi.fn(() => Promise.resolve());
  vi.stubGlobal('navigator', { ...navigator, share: ok, canShare: () => true });
  fireEvent.click(screen.getByRole('button', { name: 'Export progress' }));
  const today = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  expect(
    await screen.findByText(`Last export: ${today}`, { exact: false }),
  ).toBeInTheDocument();
  expect(await getLastExportAt(data.db)).not.toBeNull();
  const files = (ok.mock.calls[0] as unknown as [{ files: File[] }])[0].files;
  expect(files[0]!.name).toMatch(
    /^spanish-flash-cards-\d{4}-\d{2}-\d{2}\.json$/,
  );

  // download fallback
  vi.stubGlobal('navigator', { ...navigator, share: undefined });
  fireEvent.click(screen.getByRole('button', { name: 'Export progress' }));
  await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledOnce());
});

it('import reports counts, restores settings, and shows parse errors', async () => {
  const source = await testAppData();
  await markWordKnown(source.ctx, 'palabra1', 'manual', new Date());
  await markWordKnown(source.ctx, 'palabra2', 'manual', new Date());
  const backup = await exportProgress(
    source.db,
    'other-device',
    'dark',
    new Date(),
  );
  backup.settings = { ...backup.settings, newPerDay: 7, autoplay: false };
  const fileOf = (text: string) =>
    new File([text], 'b.json', { type: 'application/json' });

  const target = await testAppData();
  renderSettings(target);
  const input = (await screen.findByTestId('import-input')) as HTMLInputElement;
  expect(input).toHaveAttribute('accept', 'application/json,.json');

  fireEvent.change(input, {
    target: { files: [fileOf(JSON.stringify(backup))] },
  });
  expect(
    await screen.findByText(
      'Imported 4 new actions. 4 cards updated. Settings restored from the backup.',
    ),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByTestId('new-per-day')).toHaveTextContent('7'),
  );
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  expect(input.value).toBe('');

  // the same file again adds nothing
  fireEvent.change(input, {
    target: { files: [fileOf(JSON.stringify(backup))] },
  });
  expect(
    await screen.findByText(
      'Nothing new to import. Settings restored from the backup.',
    ),
  ).toBeInTheDocument();

  fireEvent.change(input, { target: { files: [fileOf('[1,2]')] } });
  expect(
    await screen.findByText("This file isn't a Spanish Flash Cards backup."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Imported|Nothing new/)).toBeNull();
});

it('storage line reflects storagePersisted', async () => {
  const data = await testAppData();
  const kept = renderWithState(data, { storagePersisted: true });
  const ok = screen.getByText('Storage kept by the browser');
  expect(ok.parentElement).toHaveClass('text-primary');
  kept.unmount();
  renderWithState(data, { storagePersisted: false });
  const warn = screen.getByText(
    'Storage may be cleared by iOS; export regularly.',
  );
  expect(warn).toHaveClass('text-accent-deep');
});

it('save all audio shows progress, Cancel, done and failure copy', async () => {
  const data = await testAppData();
  const total = allClipUrls(data.words).length;
  let cached = 3;
  data.player.cachedCount = vi.fn(() => cached);
  const SAVE = { name: 'Save all audio for offline (157 MB)' };

  const idle = renderWithState(data, {});
  expect(
    screen.getByText(`Audio saved for offline: 3 of ${total} clips`),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', SAVE));
  expect(idle.state.startAudioSave).toHaveBeenCalledOnce();
  idle.unmount();

  const running = renderWithState(data, {
    audioSave: { status: 'running', saved: 12, total },
  });
  expect(screen.getByText(`Saving audio… 12 of ${total}`)).toBeInTheDocument();
  expect(screen.queryByRole('button', SAVE)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(running.state.cancelAudioSave).toHaveBeenCalledOnce();
  running.unmount();

  const failed = renderWithState(data, {
    audioSave: { status: 'failed', saved: 5, total },
  });
  expect(
    screen.getByText(
      `Couldn't save all audio (5 of ${total} saved). Try again on Wi-Fi.`,
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', SAVE)).toBeInTheDocument();
  failed.unmount();

  cached = total;
  renderWithState(data, { audioSave: { status: 'done', saved: total, total } });
  expect(screen.getByText('All audio saved.')).toBeInTheDocument();
  expect(screen.queryByRole('button', SAVE)).toBeNull();
  expect(
    screen.getByText(`Audio saved for offline: ${total} of ${total} clips`),
  ).toBeInTheDocument();
});

it('Add to Home Screen opens the install sheet', async () => {
  renderSettings(await testAppData());
  fireEvent.click(
    await screen.findByRole('button', { name: /Add to Home Screen/ }),
  );
  expect(
    screen.getByRole('dialog', { name: 'Add to your Home Screen' }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('the goal and answer switches save', async () => {
  const data = await testAppData();
  renderSettings(data);
  fireEvent.click(await screen.findByLabelText('Higher daily goal'));
  await waitFor(() =>
    expect(screen.getByTestId('daily-goal')).toHaveTextContent('15'),
  );
  expect((await getSettings(data.db)).goals.map((g) => g.cards)).toEqual([
    10, 15,
  ]);
  for (const [name, key, value] of [
    ['Streak freeze', 'streakFreeze', false],
    ['Type Spanish in daily review', 'typeInReview', true],
    ['Strict accents', 'strictAccents', true],
    ['Require the article', 'requireArticle', true],
  ] as const) {
    fireEvent.click(screen.getByRole('switch', { name }));
    await waitFor(async () =>
      expect((await getSettings(data.db))[key]).toBe(value),
    );
  }
});
