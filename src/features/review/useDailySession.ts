import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppData } from '../../app/useAppData';
import { gradeCard, markWordKnown, undoLast } from '../../db/actions';
import { loadDailySession } from '../../db/dailySession';
import type { QueueItem } from '../../domain/session';
import type { Settings } from '../../domain/settings';
import type { Rating } from '../../domain/types';

export const SAVE_ERROR = "Couldn't save. Try again.";

/** The daily review swipes, unless the setting asks to type the Spanish. */
export const isTyped = (settings: Settings, item: QueueItem) =>
  settings.typeInReview && item.direction === 'en-es';

export interface DailySessionApi {
  status: 'loading' | 'ready';
  /** Fresh from the db after every action. */
  queue: QueueItem[];
  doneToday: number;
  /** An action is in flight; further calls are ignored. */
  busy: boolean;
  /** SAVE_ERROR after a rejected write (never after a failed reload). */
  error: string | null;
  /** Actions this visit > 0. */
  canUndo: boolean;
  /** False if ignored or failed. */
  grade(item: QueueItem, rating: Rating, answerMs: number): Promise<boolean>;
  knowIt(item: QueueItem): Promise<boolean>;
  /** Card ids restored; the first restored id still queued is pinned to the front. */
  undo(): Promise<string[]>;
  reload(): Promise<void>;
}

function pinFirst(queue: QueueItem[], ids: readonly string[]): QueueItem[] {
  for (const id of ids) {
    const i = queue.findIndex((q) => q.cardId === id);
    if (i >= 0) return [queue[i]!, ...queue.slice(0, i), ...queue.slice(i + 1)];
  }
  return queue;
}

export function useDailySession(): DailySessionApi {
  const { db, words, ctx, settings } = useAppData();
  const [session, setSession] = useState<{
    queue: QueueItem[];
    doneToday: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actions, setActions] = useState(0);
  // Refs, not state: two clicks in the same tick must see each other.
  const inFlight = useRef(false);
  const pinned = useRef<string[]>([]);
  const latest = useRef(0);
  const latestLoad = useRef<Promise<void>>(Promise.resolve());

  const reload = useCallback(() => {
    const token = ++latest.current;
    const load = (async () => {
      const s = await loadDailySession(db, words, new Date());
      if (token !== latest.current) return;
      setSession({
        queue: pinFirst(s.queue, pinned.current),
        doneToday: s.doneToday,
      });
    })();
    latestLoad.current = load;
    return load;
  }, [db, words]);

  useEffect(() => {
    const counter = latest;
    reload().catch(() => {});
    return () => {
      counter.current++; // drop results that arrive after unmount
    };
  }, [reload]);

  const run = useCallback(
    async <T>(
      write: () => Promise<T>,
      fallback: T,
      done: (q: QueueItem) => boolean = () => false,
    ): Promise<T> => {
      if (inFlight.current) return fallback;
      inFlight.current = true;
      setBusy(true);
      setError(null);
      try {
        let result: T;
        try {
          result = await write();
        } catch {
          setError(SAVE_ERROR);
          return fallback;
        }
        try {
          // Resolve only once the newest reload is in state: a reload superseded
          // by a newer one (e.g. on visibilitychange) commits nothing.
          await reload();
          for (let t = -1; t !== latest.current;) {
            t = latest.current;
            await latestLoad.current;
          }
        } catch {
          // The write is saved, so no save banner (a retry would write twice). Keep
          // the old queue minus the cards just acted on; the next action or
          // visibilitychange reloads.
          setSession(
            (s) => s && { ...s, queue: s.queue.filter((q) => !done(q)) },
          );
        }
        return result;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [reload],
  );

  const grade = useCallback(
    (item: QueueItem, rating: Rating, answerMs: number) =>
      run(
        async () => {
          await gradeCard(
            ctx,
            {
              wordId: item.word.id,
              direction: item.direction,
              rating,
              mode: isTyped(settings, item) ? 'typed' : 'daily',
              answerMs,
            },
            new Date(),
          );
          pinned.current = [];
          setActions((n) => n + 1);
          return true;
        },
        false,
        (q) => q.cardId === item.cardId,
      ),
    [ctx, run, settings],
  );

  const knowIt = useCallback(
    (item: QueueItem) =>
      run(
        async () => {
          await markWordKnown(ctx, item.word.id, 'daily', new Date());
          pinned.current = [];
          setActions((n) => n + 1);
          return true;
        },
        false,
        (q) => q.word.id === item.word.id,
      ),
    [ctx, run],
  );

  const undo = useCallback(
    () =>
      actions === 0
        ? Promise.resolve([])
        : run(async () => {
            const ids = await undoLast(ctx, new Date());
            if (ids.length > 0) {
              pinned.current = ids;
              setActions((n) => n - 1);
            }
            return ids;
          }, [] as string[]),
    [actions, ctx, run],
  );

  return {
    status: session ? 'ready' : 'loading',
    queue: session?.queue ?? [],
    doneToday: session?.doneToday ?? 0,
    busy,
    error,
    canUndo: actions > 0,
    grade,
    knowIt,
    undo,
    reload,
  };
}
