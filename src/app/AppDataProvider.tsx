import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Button } from '../ui/Button';
import { openAppData, type AppData } from './appData';

const AppDataContext = createContext<AppData | null>(null);

export function useAppData(): AppData {
  const data = useContext(AppDataContext);
  if (!data) throw new Error('useAppData must be used inside AppDataProvider');
  return data;
}

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: AppData };

const SCREEN =
  'flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center text-ink';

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
  return (
    <AppDataContext.Provider value={state.data}>
      {children}
    </AppDataContext.Provider>
  );
}
