import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { AudioPlayer } from '../audio/player';
import { testAppData } from '../test/appData';
import { AppDataProvider } from './AppDataProvider';
import { useAppData } from './useAppData';

function Probe() {
  const { settings, ctx, storagePersisted, updateSettings } = useAppData();
  return (
    <div>
      <p>newPerDay {settings.newPerDay}</p>
      <p>retention {ctx.retention}</p>
      <p>persisted {String(storagePersisted)}</p>
      <button
        onClick={() => void updateSettings({ newPerDay: 7, retention: 0.9 })}
      >
        save
      </button>
    </div>
  );
}

function Saver({ label }: { label: string }) {
  const { audioSave, startAudioSave } = useAppData();
  return (
    <div>
      <p>
        {label} {audioSave.status} {audioSave.saved}/{audioSave.total}
      </p>
      <button onClick={startAudioSave}>start {label}</button>
    </div>
  );
}

it('updateSettings saves, updates useAppData().settings and ctx.retention', async () => {
  const data = await testAppData();
  render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <Probe />
    </AppDataProvider>,
  );
  await screen.findByText(/^newPerDay/);
  await waitFor(() =>
    expect(screen.getByText(/^persisted/).textContent).not.toBe(
      'persisted null',
    ),
  );
  fireEvent.click(screen.getByText('save'));
  await screen.findByText('newPerDay 7');
  expect(screen.getByText('retention 0.9')).toBeTruthy();
  expect((await data.db.meta.get('settings'))?.value).toMatchObject({
    newPerDay: 7,
    retention: 0.9,
  });
});

it('the audio-save run continues after the consumer unmounts (Review Focus 3)', async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const player: AudioPlayer = {
    ensureCached: vi.fn(async () => {
      await gate;
      return true;
    }),
    play: vi.fn(() => Promise.resolve()),
    prefetch: vi.fn(),
    unlock: vi.fn(),
    cachedCount: vi.fn(() => 0),
    isCached: vi.fn(() => false),
  };
  const data = await testAppData({ player });
  const open = () => Promise.resolve(data);
  const view = render(
    <AppDataProvider open={open}>
      <Saver label="A" />
    </AppDataProvider>,
  );
  fireEvent.click(await screen.findByText('start A'));
  await screen.findByText(/A running/);
  // swap the consumer while the provider stays mounted
  view.rerender(
    <AppDataProvider open={open}>
      <Saver label="B" />
    </AppDataProvider>,
  );
  await screen.findByText(/B running/);
  await act(async () => release());
  await screen.findByText(/B done 60\/60/);
});
