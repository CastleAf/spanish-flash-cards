import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppData } from '../../app/useAppData';
import { practiceCard, undoLast } from '../../db/actions';
import { loadCardMap } from '../../db/words';
import { endlessBatch, practiceBatch } from '../../domain/practice';
import type { QueueItem } from '../../domain/session';
import { cardIdOf } from '../../domain/ids';
import type { Rating } from '../../domain/types';
import { filterWords } from '../../domain/words';
import { Button } from '../../ui/Button';
import { sessionClipUrls } from '../review/prefetch';
import { CardSession, type AnswerStyle } from '../review/ReviewScreen';
import { SAVE_ERROR } from '../review/useDailySession';
import { readFilter } from '../words/filterParams';

// Endless practice loads the next batch when this few cards are left.
const LOW = 5;

const STYLES: { value: AnswerStyle; label: string }[] = [
  { value: 'cards', label: 'Flash cards' },
  { value: 'typed', label: 'Type the Spanish' },
  { value: 'mc', label: 'Multiple choice' },
  { value: 'listening', label: 'Listening' },
];

/** Batches are ES→EN; typed answers ask for the Spanish instead. */
const asked = (items: QueueItem[], style: AnswerStyle): QueueItem[] =>
  style === 'typed'
    ? items.map((q) => ({
        ...q,
        cardId: cardIdOf(q.word.id, 'en-es'),
        direction: 'en-es',
      }))
    : items;

export default function PracticeScreen({ endless = false }) {
  const [round, setRound] = useState(0);
  const [params] = useSearchParams();
  const style =
    STYLES.find((s) => s.value === params.get('answer'))?.value ?? 'cards';
  return (
    <PracticeRound
      key={`${style}-${round}`}
      endless={endless}
      style={style}
      onAgain={() => setRound((n) => n + 1)}
    />
  );
}

/** One batch of the words that match the filters in the URL, or studied words without end. */
function PracticeRound({
  endless,
  style,
  onAgain,
}: {
  endless: boolean;
  style: AnswerStyle;
  onAgain: () => void;
}) {
  const { db, words, ctx, player } = useAppData();
  const [params, setParams] = useSearchParams();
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
        setBatch((b) => b ?? asked(next, style));
      }),
    [db, words, search, endless, style],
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
    setBatch((b) => [...b!, ...asked(next, style)]);
    player.prefetch(sessionClipUrls(next));
  };

  const grade = (item: QueueItem, rating: Rating, answerMs: number) =>
    save(async () => {
      await practiceCard(
        ctx,
        {
          cardId: item.cardId,
          rating,
          mode: style !== 'cards' ? style : endless ? 'endless' : 'topic',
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

  const pickStyle = (value: string) => {
    // Inside the tap, so iOS lets listening practice play on its own.
    player.unlock();
    const next = new URLSearchParams(params);
    if (value === 'cards') next.delete('answer');
    else next.set('answer', value);
    setParams(next, { replace: true });
  };
  const control = (
    <label className="relative flex h-11 items-center">
      <span
        aria-hidden="true"
        className="rounded-full bg-header-track px-4 py-1.5 text-[14px] font-bold text-header-text"
      >
        {STYLES.find((s) => s.value === style)!.label} ▾
      </span>
      <select
        aria-label="Answer by"
        value={style}
        onChange={(e) => pickStyle(e.target.value)}
        className="absolute inset-0 size-full opacity-0"
      >
        {STYLES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );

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
      styleOf={() => style}
      control={control}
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
