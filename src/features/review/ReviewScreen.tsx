import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useAppData } from '../../app/useAppData';
import { clipUrl, type AudioPlayer } from '../../audio/player';
import type { QueueItem } from '../../domain/session';
import { Card, type CardExit } from './Card';
import { GradeBar } from './GradeBar';
import { ReviewHeader } from './ReviewHeader';
import { ReviewLayout } from './ReviewLayout';
import type { SwipeDir } from './swipe';
import { sessionClipUrls } from './prefetch';
import { useDailySession, type DailySessionApi } from './useDailySession';

const EXIT_MS = 330;

function exitDelay(): number {
  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return reduced ? 0 : EXIT_MS;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function autoplay(player: AudioPlayer, enabled: boolean, item: QueueItem) {
  if (!enabled || !item.word.audio) return;
  player.play(clipUrl(item.word.audio.word)).catch(() => {});
}

export default function ReviewScreen() {
  return <CardSession api={useDailySession()} exitTo="/" />;
}

/** Shows a queue card by card. Once it is empty: `done`, or straight to `exitTo` without one. */
export function CardSession({
  api,
  exitTo,
  title,
  nextCaption,
  endless,
  done,
}: {
  api: Omit<DailySessionApi, 'knowIt'> &
    Partial<Pick<DailySessionApi, 'knowIt'>>;
  exitTo: string;
  title?: string;
  nextCaption?: string;
  endless?: boolean;
  done?: { card: ReactNode; footer: ReactNode };
}) {
  const { settings, player } = useAppData();
  const navigate = useNavigate();
  const location = useLocation();

  const [shown, setShown] = useState<QueueItem | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [exit, setExit] = useState<CardExit>(null);
  const [pendingNext, setPendingNext] = useState(false);
  // Show queue[0] on the next render that has the fresh queue; true for the first load.
  const [advance, setAdvance] = useState(true);
  const [nonce, setNonce] = useState(0);
  // Held from the input that starts an action until the next card is shown.
  const acting = useRef(false);
  const shownAt = useRef(0);
  const skipAutoplay = useRef(
    (location.state as { autoplayed?: boolean } | null)?.autoplayed === true,
  );
  // Bumped by each visibility reload; the effect prefetches once per value.
  const [loadGen, setLoadGen] = useState(0);
  const prefetchedGen = useRef(-1);

  const { status, queue, reload } = api;

  // Adjusted during render, so the old card never paints with the new state.
  if (advance && status === 'ready') {
    setAdvance(false);
    setShown(queue[0] ?? null);
    setFlipped(false);
    setExit(null);
    setPendingNext(false);
    setNonce((n) => n + 1);
  }

  // The new card is on screen: accept input again and start its answer clock.
  useEffect(() => {
    shownAt.current = Date.now();
    acting.current = false;
  }, [nonce]);

  // Prefetch after the first load and after each visibility reload, not after grades.
  useEffect(() => {
    if (status !== 'ready' || prefetchedGen.current === loadGen) return;
    prefetchedGen.current = loadGen;
    player.prefetch(sessionClipUrls(queue));
  }, [status, queue, player, loadGen]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible')
        reload()
          .then(() => setLoadGen((n) => n + 1))
          .catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  const playWord = (item: QueueItem) =>
    autoplay(player, settings.autoplay, item);

  // A new card arrived: autoplay the Spanish front.
  useEffect(() => {
    if (!shown) return;
    const skip = skipAutoplay.current;
    skipAutoplay.current = false;
    if (!skip && shown.direction === 'es-en')
      autoplay(player, settings.autoplay, shown);
  }, [shown, player, settings.autoplay]);

  const finished =
    status === 'ready' && !shown && !advance && queue.length === 0;
  if (finished && !done) return <Navigate to={exitTo} />;

  const locked = api.busy || exit !== null;

  /** Exit `dir`, then show the fresh queue[0] once the exit and `action` are both done. */
  const leave = (dir: SwipeDir, action: Promise<boolean>) => {
    acting.current = true;
    setExit(dir);
    void Promise.all([wait(exitDelay()), action]).then(([, ok]) => {
      if (ok) {
        setAdvance(true);
      } else {
        setExit(null);
        acting.current = false;
      }
    });
  };

  const next = () => {
    if (!acting.current) leave('left', Promise.resolve(true));
  };

  const onGrade = (dir: SwipeDir) => {
    if (!shown || acting.current) return;
    if (pendingNext) return next();
    const answerMs = Date.now() - shownAt.current;
    if (dir === 'left' && !flipped) {
      // Forgot on the front: record it, show the answer, wait for Next card.
      acting.current = true;
      setFlipped(true);
      setPendingNext(true);
      if (shown.direction === 'en-es') playWord(shown);
      void api.grade(shown, 'again', answerMs).then((ok) => {
        if (!ok) setPendingNext(false);
        acting.current = false;
      });
      return;
    }
    const rating = dir === 'left' ? 'again' : dir === 'right' ? 'good' : 'easy';
    leave(dir, api.grade(shown, rating, answerMs));
  };

  const onFlip = () => {
    if (!shown || acting.current) return;
    if (pendingNext) return next();
    if (!flipped && shown.direction === 'en-es') playWord(shown);
    setFlipped(!flipped);
  };

  const onKnowIt = () => {
    if (!shown || acting.current || !api.knowIt) return;
    leave('up', api.knowIt(shown));
  };

  const onUndo = () => {
    if (acting.current) return;
    acting.current = true;
    void api.undo().then((ids) => {
      if (ids.length > 0) setAdvance(true);
      else acting.current = false;
    });
  };

  return (
    <ReviewLayout
      header={
        <ReviewHeader
          title={title}
          endless={endless}
          doneToday={api.doneToday}
          remaining={queue.length}
          canUndo={api.canUndo}
          onBack={() => navigate(exitTo)}
          onUndo={onUndo}
        />
      }
      card={
        finished
          ? done?.card
          : shown && (
              <Card
                key={`${shown.cardId}#${nonce}`}
                item={shown}
                flipped={flipped}
                exit={exit}
                frontHint="Tap to reveal"
                allowUp
                disabled={locked}
                onFlip={onFlip}
                onSwipe={onGrade}
                onPlay={(url, slow) => player.play(url, { slow })}
              />
            )
      }
      footer={
        <>
          {api.error && (
            <p
              role="alert"
              className="absolute inset-x-6 bottom-full mb-3 rounded-control bg-accent-soft px-4 py-3 text-center text-[14px] font-semibold text-accent-deep"
            >
              {api.error}
            </p>
          )}
          {shown && (
            <GradeBar
              mode={pendingNext ? 'next' : 'grade'}
              isNew={shown.isNew}
              disabled={locked}
              nextCaption={nextCaption}
              onGrade={onGrade}
              onNext={next}
              onKnowIt={onKnowIt}
            />
          )}
          {finished && done?.footer}
        </>
      }
    />
  );
}
