import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppData } from '../../app/useAppData';
import { practiceCard, undoLast } from '../../db/actions';
import { loadCardMap } from '../../db/words';
import { practiceBatch } from '../../domain/practice';
import type { QueueItem } from '../../domain/session';
import type { Rating } from '../../domain/types';
import { filterWords } from '../../domain/words';
import { Button } from '../../ui/Button';
import { CardSession } from '../review/ReviewScreen';
import { SAVE_ERROR } from '../review/useDailySession';
import { readFilter } from '../words/filterParams';

export default function PracticeScreen() {
  const [round, setRound] = useState(0);
  return <PracticeRound key={round} onAgain={() => setRound((n) => n + 1)} />;
}

/** One batch of the words that match the filters in the URL. */
function PracticeRound({ onAgain }: { onAgain: () => void }) {
  const { db, words, ctx } = useAppData();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const search = params.toString();
  const wordsUrl = `/words${search ? `?${search}` : ''}`;

  const [batch, setBatch] = useState<QueueItem[] | null>(null);
  const [answered, setAnswered] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Also runs when the app becomes visible again: it retries a failed load, but never swaps a loaded batch.
  const reload = useCallback(
    () =>
      loadCardMap(db).then((cards) => {
        const filter = readFilter(new URLSearchParams(search));
        const next = practiceBatch(
          filterWords(words, cards, filter),
          cards,
          Math.random,
        );
        setBatch((b) => b ?? next);
      }),
    [db, words, search],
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

  const grade = ({ cardId }: QueueItem, rating: Rating, answerMs: number) =>
    save(async () => {
      await practiceCard(
        ctx,
        { cardId, rating, mode: 'topic', answerMs },
        new Date(),
      );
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
      exitTo={wordsUrl}
      title="Practice"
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
            <Button variant="secondary" onClick={() => navigate(wordsUrl)}>
              Back to words
            </Button>
          </div>
        ),
      }}
    />
  );
}
