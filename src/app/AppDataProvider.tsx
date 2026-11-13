import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { allClipUrls, saveAllClips } from '../audio/saveAll';
import { saveSettings } from '../db/db';
import type { Settings } from '../domain/settings';
import { Button } from '../ui/Button';
import { openAppData, type AppData } from './appData';
import { ensurePersistentStorage } from './persistence';
import {
  AppDataContext,
  type AppState,
  type AudioSaveState,
} from './useAppData';

export type { AppState, AudioSaveState };

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: AppData };

const SCREEN =
  'flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center text-ink';

function ReadyProvider({
  data,
  children,
}: {
  data: AppData;
  children: ReactNode;
}) {
  const { db, words, player } = data;
  const [live, setLive] = useState({
    settings: data.settings,
    ctx: data.ctx,
  });
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(
    null,
  );
  const [audioSave, setAudioSave] = useState<AudioSaveState>({
    status: 'idle',
    saved: 0,
    total: 0,
  });
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    void ensurePersistentStorage().then((ok) => {
      if (!cancelled) setStoragePersisted(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => () => abort.current?.abort(), []);

  const updateSettings = useCallback(
    (patch: Partial<Settings>): Promise<Settings> => {
      // Serialised: the last write wins and state matches the DB.
      const run = chain.current.then(async () => {
        const s = await saveSettings(db, patch);
        await data.ctx.pool.ensure([s.retention]);
        setLive((l) => ({
          settings: s,
          ctx: { ...l.ctx, retention: s.retention },
        }));
        return s;
      });
      chain.current = run.catch(() => {});
      return run;
    },
    [db, data.ctx.pool],
  );

  const startAudioSave = useCallback(() => {
    if (abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    const urls = allClipUrls(words);
    setAudioSave({ status: 'running', saved: 0, total: urls.length });
    void saveAllClips(player, urls, {
      signal: controller.signal,
      onProgress: (saved, total) =>
        setAudioSave({ status: 'running', saved, total }),
    }).then((r) => {
      if (abort.current === controller) abort.current = null;
      setAudioSave(r);
    });
  }, [player, words]);

  const cancelAudioSave = useCallback(() => abort.current?.abort(), []);

  const value = useMemo<AppState>(
    () => ({
      ...data,
      ...live,
      updateSettings,
      storagePersisted,
      audioSave,
      startAudioSave,
      cancelAudioSave,
    }),
    [
      data,
      live,
      updateSettings,
      storagePersisted,
      audioSave,
      startAudioSave,
      cancelAudioSave,
    ],
  );
  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function AppDataProvider({
  children,
  open = openAppData,
}: {
  children: ReactNode;
  open?: () => Promise<AppData>;
}) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    open().then(
      (data) => {
        if (!cancelled) setState({ status: 'ready', data });
      },
      () => {
        if (!cancelled) setState({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [open, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  if (state.status === 'loading')
    return (
      <div className={SCREEN}>
        <p className="text-[14px] text-muted">Loading…</p>
      </div>
    );
  if (state.status === 'error')
    return (
      <div className={SCREEN}>
        <p className="text-[14px] text-muted">
          Couldn't load the word list. Check your connection and try again.
        </p>
        <Button variant="primary" onClick={retry} className="px-8">
          Retry
        </Button>
      </div>
    );
  return <ReadyProvider data={state.data}>{children}</ReadyProvider>;
}
