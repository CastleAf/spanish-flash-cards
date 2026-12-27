import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useAppData } from '../../app/useAppData';
import {
  addDays,
  dailyTotals,
  forecast,
  formatDuration,
  knownByLevel,
  streak,
  trueRetention,
} from '../../domain/progress';
import { studyDayStart } from '../../domain/studyDay';
import type { CardState, ReviewLog } from '../../domain/types';
import { Button } from '../../ui/Button';
import { HeaderBubble } from '../../ui/HeaderBubble';
import { StatPanel } from '../../ui/StatPanel';
import { TAB_BAR_SPACE, TabBar } from '../../ui/TabBar';
import { Forecast, Heatmap } from './charts';

const SHELL = `flex min-h-dvh flex-col bg-bg pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-ink ${TAB_BAR_SPACE}`;
const fmt = (n: number) => n.toLocaleString('en-GB');

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-streak bg-surface px-[18px] py-4 shadow-button">
      <h2 className="text-[15px] font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

export default function StatsScreen() {
  const { db, words, settings } = useAppData();
  const [data, setData] = useState<{
    events: ReviewLog[];
    cards: CardState[];
    now: Date;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let current = true;
    Promise.all([db.events.toArray(), db.cards.toArray()]).then(
      ([events, cards]) => {
        if (!current) return;
        setFailed(false);
        setData({ events, cards, now: new Date() });
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [db, attempt]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  if (!data)
    return (
      <main className={SHELL}>
        {failed && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-[14px] text-muted">Couldn't load your stats.</p>
            <Button variant="primary" onClick={reload} className="px-8">
              Retry
            </Button>
          </div>
        )}
        <TabBar />
      </main>
    );

  const { events, cards, now } = data;
  const { goals, streakFreeze } = settings;
  const today = studyDayStart(now);
  const totals = dailyTotals(events);
  const { days } = streak({ totals, goals, freeze: streakFreeze, now });
  const memory = trueRetention(events, now);
  const pct =
    memory.reviews === 0
      ? null
      : Math.round((100 * memory.remembered) / memory.reviews);
  const levels = knownByLevel(words, new Map(cards.map((c) => [c.id, c])));
  const studied = (lastDays: number) => {
    let ms = 0;
    for (let i = 0; i < lastDays; i++)
      ms += totals.get(addDays(today, -i).getTime())?.ms ?? 0;
    return formatDuration(ms);
  };

  return (
    <main className={SHELL}>
      <HeaderBubble height={182}>
        <h1 className="text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em] text-header-text">
          Stats
        </h1>
      </HeaderBubble>
      <div className="relative mt-[22px] flex flex-col gap-3.5 px-6">
        <StatPanel
          items={[
            { value: fmt(days), label: 'day streak', tone: 'accent' },
            {
              value: fmt(levels.reduce((n, l) => n + l.known, 0)),
              label: 'words known',
              tone: 'primary',
            },
            {
              value: pct === null ? '–' : `${pct}%`,
              label: 'remembered',
              tone: 'ink',
            },
          ]}
        />
        <Panel title="Cards per day">
          <Heatmap totals={totals} goals={goals} today={today} />
        </Panel>
        <Panel title="Words known by level">
          <ul className="flex flex-col gap-2.5">
            {levels.map(({ level, known, total }) => (
              <li key={level} className="flex items-center gap-3 text-[13px]">
                <span className="w-6 font-bold">{level}</span>
                <span
                  aria-hidden="true"
                  className="h-2 flex-1 rounded-full bg-primary-soft"
                >
                  <span
                    className="block h-2 rounded-full bg-primary"
                    style={{ width: `${(100 * known) / (total || 1)}%` }}
                  />
                </span>
                <span className="w-[92px] text-right text-muted">
                  {`${fmt(known)} of ${fmt(total)}`}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Reviews in the next 30 days">
          <Forecast counts={forecast(words, cards, now)} today={today} />
        </Panel>
        <Panel title="Memory">
          <p className="text-[13px] leading-[1.45] text-muted">
            {pct === null
              ? 'This fills in once you review words you learned on an earlier day.'
              : `You remembered ${pct}% of ${fmt(memory.reviews)} ${memory.reviews === 1 ? 'review' : 'reviews'} in the last 30 days. Your target is ${Math.round(settings.retention * 100)}%.`}
          </p>
        </Panel>
        <Panel title="Time studied">
          <dl className="flex flex-col gap-1.5 text-[13px]">
            {(
              [
                ['Today', 1],
                ['Last 7 days', 7],
                ['Last 30 days', 30],
              ] as const
            ).map(([label, n]) => (
              <div key={label} className="flex justify-between">
                <dt className="text-muted">{label}</dt>
                <dd className="font-bold">{studied(n)}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
      <TabBar />
    </main>
  );
}
