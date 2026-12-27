import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppData } from '../../app/useAppData';
import { practiceCard, undoLast } from '../../db/actions';
import { loadCardMap } from '../../db/words';
import { endlessBatch, practiceBatch } from '../../domain/practice';
import type { QueueItem } from '../../domain/session';
import type { Rating } from '../../domain/types';
import { filterWords } from '../../domain/words';
import { Button } from '../../ui/Button';
import { sessionClipUrls } from '../review/prefetch';
import { CardSession } from '../review/ReviewScreen';
import { SAVE_ERROR } from '../review/useDailySession';
import { readFilter } from '../words/filterParams';

// Endless practice loads the next batch when this few cards are left.
const LOW = 5;

export default function PracticeScreen({ endless = false }) {
  const [round, setRound] = useState(0);
  return (
    <PracticeRound
      key={round}
      endless={endless}
      onAgain={() => setRound((n) => n + 1)}
    />
  );
}

/** One batch of the words that match the filters in the URL, or studied words without end. */
function PracticeRound({
  endless,
  onAgain,
}: {
  endless: boolean;
  onAgain: () => void;
}) {
  const { db, words, ctx, player } = useAppData();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const search = params.toString();
  const exitTo = endless ? '/' : `/words${search ? `?${search}` : ''}`;

  const [batch, setBatch] = useState<QueueItem[] | null>(null);
  const [answered, setAnswered] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Also runs when the app becomes visible again: it retries a failed load, but never swaps a loaded batch.
  const reload = useCallback(
    () =>
      loadCardMap(db).then((cards) => {
        const filter = readFilter(new URLSearchParams(search));
        const next = endless
          ? endlessBatch(words, cards, Math.random)
          : practiceBatch(
              filterWords(words, cards, filter),
              cards,
              Math.random,
            );
        setBatch((b) => b ?? next);
      }),
    [db, words, search, endless],
  );

  useEffect(() => {
    reload().catch(() => {});
  }, [reload]);

  const save = async <T,>(write: () => Promise<T>, fallback: T): Promise<T> => {
    setError(null);
    setBusy(true);
    try {
      return await write();
    } catch {
      setError(SAVE_ERROR);
      return fallback;
    } finally {
      setBusy(false);
    }
  };

  /** Adds a batch without the words still queued or just shown. */
  const topUp = async (current: QueueItem) => {
    const left = batch!.slice(answered + 1);
    if (left.length > LOW) return;
    const skip = new Set([current, ...left].map((q) => q.word.id));
    const next = endlessBatch(words, await loadCardMap(db), Math.random, skip);
    setBatch((b) => [...b!, ...next]);
    player.prefetch(sessionClipUrls(next));
  };

  const grade = (item: QueueItem, rating: Rating, answerMs: number) =>
    save(async () => {
      await practiceCard(
        ctx,
        {
          cardId: item.cardId,
          rating,
          mode: endless ? 'endless' : 'topic',
          answerMs,
        },
        new Date(),
      );
      // The answer is saved, so a failed load is no error: the next answer retries.
      if (endless) await topUp(item).catch(() => {});
      setAnswered((n) => n + 1);
      return true;
    }, false);

  const undo = () =>
    save(async () => {
      const ids = await undoLast(ctx, new Date());
      if (ids.length > 0) setAnswered((n) => n - 1);
      return ids;
    }, [] as string[]);

  const total = batch?.length ?? 0;
  return (
    <CardSession
      api={{
        status: batch ? 'ready' : 'loading',
        queue: batch?.slice(answered) ?? [],
        doneToday: answered,
        busy,
        error,
        canUndo: answered > 0,
        grade,
        undo,
        reload,
      }}
      exitTo={exitTo}
      title="Practice"
      endless={endless}
      nextCaption="Marked as forgotten."
      done={{
        card: (
          <div className="flex h-full items-center justify-center px-6">
            <p className="text-center text-[20px] font-bold">
              {total === 0
                ? 'No words to practice.'
                : `Practiced ${total} ${total === 1 ? 'word' : 'words'}.`}
            </p>
          </div>
        ),
        footer: (
          <div className="flex flex-col gap-3">
            {total > 0 && (
              <Button variant="primary" onClick={onAgain}>
                Keep practicing
              </Button>
            )}
            <Button variant="secondary" onClick={() => navigate(exitTo)}>
              {endless ? 'Back to today' : 'Back to words'}
            </Button>
          </div>
        ),
      }}
    />
  );
}
