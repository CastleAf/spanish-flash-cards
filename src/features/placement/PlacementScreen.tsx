import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAppData } from '../../app/useAppData';
import { clipUrl } from '../../audio/player';
import { markWordKnown, undoLast } from '../../db/actions';
import { loadPlacementBatch } from '../../db/placement';
import { cardIdOf } from '../../domain/ids';
import type { QueueItem } from '../../domain/session';
import type { Word } from '../../domain/types';
import { Button } from '../../ui/Button';
import { Card, type CardExit } from '../review/Card';
import { ReviewHeader } from '../review/ReviewHeader';
import { ReviewLayout } from '../review/ReviewLayout';
import type { SwipeDir } from '../review/swipe';
import { SAVE_ERROR } from '../review/useDailySession';

const EXIT_MS = 330;

function exitDelay(): number {
  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return reduced ? 0 : EXIT_MS;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const toItem = (word: Word): QueueItem => ({
  cardId: cardIdOf(word.id, 'es-en'),
  word,
  direction: 'es-en',
  isNew: true,
});

const ARROW = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const ANSWER =
  'flex h-[58px] items-center justify-center gap-1.5 rounded-control text-[15px] font-bold transition-transform duration-[160ms] active:scale-[.96] disabled:opacity-50 motion-reduce:transition-none';

export default function PlacementScreen() {
  const { db, words, settings, ctx, player } = useAppData();
  const navigate = useNavigate();

  const [batch, setBatch] = useState<Word[] | null>(null);
  const [index, setIndex] = useState(0);
  // known[i]: card i was answered "I know it" (and not undone).
  const [known, setKnown] = useState<boolean[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [exit, setExit] = useState<CardExit>(null);
  const [nonce, setNonce] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const acting = useRef(false);

  useEffect(() => {
    let live = true;
    loadPlacementBatch(db, words)
      .then((b) => {
        if (!live) return;
        setBatch(b);
        player.prefetch(
          b.flatMap((w) =>
            w.audio ? [clipUrl(w.audio.word), clipUrl(w.audio.example)] : [],
          ),
        );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [db, words, player]);

  const total = batch?.length ?? 0;
  const word = batch && index < total ? batch[index]! : null;
  const item = word ? toItem(word) : null;

  useEffect(() => {
    if (!word?.audio || !settings.autoplay) return;
    player.play(clipUrl(word.audio.word)).catch(() => {});
  }, [word, nonce, player, settings.autoplay]);

  const show = (i: number) => {
    setIndex(i);
    setFlipped(false);
    setExit(null);
    setNonce((n) => n + 1);
    acting.current = false;
  };

  /** Exit `dir`, then show card `to` once the exit and `action` are both done. */
  const leave = (dir: SwipeDir, action: Promise<boolean>, to: number) => {
    acting.current = true;
    setExit(dir);
    void Promise.all([wait(exitDelay()), action]).then(([, ok]) => {
      if (ok) {
        show(to);
      } else {
        setExit(null);
        acting.current = false;
      }
    });
  };

  const answer = (dir: SwipeDir) => {
    if (!word || acting.current) return;
    if (dir === 'up') return;
    setError(null);
    const record = (isKnown: boolean) =>
      setKnown((k) => {
        const next = k.slice(0, index);
        next[index] = isKnown;
        return next;
      });
    if (dir === 'left') {
      record(false);
      leave('left', Promise.resolve(true), index + 1);
      return;
    }
    leave(
      'right',
      markWordKnown(ctx, word.id, 'placement', new Date()).then(
        () => {
          record(true);
          return true;
        },
        () => {
          setError(SAVE_ERROR);
          return false;
        },
      ),
      index + 1,
    );
  };

  const onFlip = () => {
    if (!word || acting.current) return;
    setFlipped(!flipped);
  };

  const onUndo = () => {
    if (index === 0 || acting.current) return;
    acting.current = true;
    setError(null);
    const stepBack = () => show(index - 1);
    if (!known[index - 1]) return stepBack();
    undoLast(ctx, new Date()).then(
      () => {
        setKnown((k) => k.slice(0, index - 1));
        stepBack();
      },
      () => {
        setError(SAVE_ERROR);
        acting.current = false;
      },
    );
  };

  const marked = known.filter(Boolean).length;
  const finished = batch !== null && !word;
  const locked = exit !== null;

  return (
    <ReviewLayout
      header={
        <ReviewHeader
          title="Skip words I know"
          backLabel="Back to today"
          undoLabel="Undo last answer"
          doneToday={finished ? 0 : index}
          remaining={finished ? 0 : total - index}
          canUndo={index > 0 && !locked}
          onBack={() => navigate('/')}
          onUndo={onUndo}
        />
      }
      card={
        item ? (
          <Card
            key={`${item.cardId}#${nonce}`}
            item={item}
            flipped={flipped}
            exit={exit}
            frontHint="Tap to check the meaning"
            allowUp={false}
            disabled={locked}
            onFlip={onFlip}
            onSwipe={answer}
            onPlay={(url, slow) => player.play(url, { slow })}
          />
        ) : finished ? (
          <div className="flex h-full items-center justify-center px-6">
            <p className="text-center text-[20px] font-bold">
              {total === 0
                ? 'Every word has been seen already.'
                : `Marked ${marked} ${marked === 1 ? 'word' : 'words'} as known.`}
            </p>
          </div>
        ) : null
      }
      footer={
        <>
          {error && (
            <p
              role="alert"
              className="absolute inset-x-6 bottom-full mb-3 rounded-control bg-accent-soft px-4 py-3 text-center text-[14px] font-semibold text-accent-deep"
            >
              {error}
            </p>
          )}
          {finished ? (
            <Button
              variant="primary"
              onClick={() => navigate('/')}
              className="w-full"
            >
              Back to today
            </Button>
          ) : (
            word && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-[10px]">
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => answer('left')}
                    className={`${ANSWER} bg-surface text-accent-deep shadow-button`}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      {...ARROW}
                      aria-hidden="true"
                    >
                      <path d="M19 12H5M11 6l-6 6 6 6" />
                    </svg>
                    Don't know
                  </button>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => answer('right')}
                    className={`${ANSWER} bg-primary text-on-primary shadow-cta`}
                  >
                    I know it
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      {...ARROW}
                      aria-hidden="true"
                    >
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </button>
                </div>
                <p className="text-center text-[13px] text-muted">
                  Swipe right if you know it. Known words skip ahead six months.
                </p>
              </div>
            )
          )}
        </>
      }
    />
  );
}
