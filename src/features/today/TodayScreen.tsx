import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAppData } from '../../app/AppDataProvider';
import { clipUrl } from '../../audio/player';
import { loadTodaySummary, type TodaySummary } from '../../db/dailySession';
import { Button } from '../../ui/Button';
import { HeaderBubble } from '../../ui/HeaderBubble';
import { StatPanel } from '../../ui/StatPanel';

const SHELL =
  'flex min-h-dvh flex-col bg-bg pr-[env(safe-area-inset-right)] pb-[calc(env(safe-area-inset-bottom)+30px)] pl-[env(safe-area-inset-left)] text-ink';

export default function TodayScreen() {
  const { db, words, settings, player } = useAppData();
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<{
    summary: TodaySummary;
    date: string;
  } | null>(null);

  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    const now = new Date();
    try {
      const summary = await loadTodaySummary(db, words, now);
      if (token !== latest.current) return;
      const date = now.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });
      setFailed(false);
      setLoaded({ summary, date });
      // So Start review usually finds the first clip cached and plays it inside the tap.
      const audio = summary.session.queue[0]?.word.audio;
      if (audio) player.prefetch([clipUrl(audio.word), clipUrl(audio.example)]);
    } catch {
      if (token === latest.current) setFailed(true);
    }
  }, [db, words, player]);

  useEffect(() => {
    const counter = latest;
    void load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      counter.current++; // drop results that arrive after unmount
    };
  }, [load]);

  if (!loaded)
    return (
      <main className={SHELL}>
        {failed && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-[14px] text-muted">
              Couldn't load today's cards.
            </p>
            <Button
              variant="primary"
              onClick={() => void load()}
              className="px-8"
            >
              Retry
            </Button>
          </div>
        )}
      </main>
    );

  const { summary, date } = loaded;
  const { session, stats, tomorrow } = summary;
  const { counts } = session;
  const isToday = counts.reviews + counts.newWords + counts.production > 0;

  // Inside the tap, so iOS lets later autoplay through.
  const unlockAudio = () => {
    if (settings.autoplay) player.unlock();
  };

  const start = () => {
    unlockAudio();
    const first = session.queue[0];
    if (settings.autoplay && first?.direction === 'es-en' && first.word.audio) {
      // Inside the tap, so iOS allows it.
      player.play(clipUrl(first.word.audio.word)).catch(() => {});
      navigate('/review', { state: { autoplayed: true } });
    } else {
      navigate('/review');
    }
  };

  const reviewsWord = tomorrow.reviews === 1 ? 'review' : 'reviews';

  return (
    <main className={SHELL}>
      <HeaderBubble height={210}>
        <span className="text-[13px] font-bold text-header-muted">{date}</span>
        <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.03em] text-header-text">
          {isToday ? 'Today' : 'Done for today'}
        </h1>
        <span lang="es" className="text-[17px] font-bold text-header-muted">
          {isToday ? '¡Vamos!' : '¡Hasta mañana!'}
        </span>
      </HeaderBubble>
      <div className="flex flex-1 flex-col px-6">
        <div className="relative mt-[30px]">
          <StatPanel
            items={
              isToday
                ? [
                    {
                      value: String(counts.reviews),
                      label: 'reviews',
                      tone: 'primary',
                    },
                    {
                      value: String(counts.newWords),
                      label: 'new words',
                      tone: 'accent',
                    },
                    {
                      value: String(counts.production),
                      label: 'production',
                      tone: 'ink',
                    },
                  ]
                : [
                    {
                      value: String(stats.reviewed),
                      label: 'reviewed',
                      tone: 'primary',
                    },
                    {
                      value: String(stats.newWords),
                      label: 'new words',
                      tone: 'accent',
                    },
                    {
                      value:
                        stats.rememberedPct === null
                          ? '–'
                          : `${stats.rememberedPct}%`,
                      label: 'remembered',
                      tone: 'ink',
                    },
                  ]
            }
          />
        </div>
        {isToday && (
          <p className="mt-3.5 px-2 text-center text-[13px] leading-[1.45] text-muted">
            Production cards ask for the Spanish, for words you have already
            learned.
          </p>
        )}
        <div className="flex-1" />
        {!isToday && (
          <p className="mb-3.5 text-center text-[14px] text-muted">
            {`Tomorrow: ${tomorrow.reviews} ${reviewsWord} and ${tomorrow.newCards} new`}
          </p>
        )}
        <div className="flex flex-col gap-3">
          {isToday && (
            <Button variant="primary" onClick={start}>
              Start review
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              unlockAudio();
              navigate('/placement');
            }}
          >
            Skip words I know
          </Button>
        </div>
      </div>
    </main>
  );
}
