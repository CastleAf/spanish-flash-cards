import { useEffect, useState } from 'react';
import { useAppData } from '../../app/useAppData';
import {
  addDays,
  dailyTotals,
  formatDuration,
  goalOn,
  streak,
  weekStart,
  type DailyTotals,
} from '../../domain/progress';
import { studyDayStart } from '../../domain/studyDay';

/** The streak, today's goal, and this week's days. Loads on its own, and again whenever `refresh` changes. */
export function StreakPanel({ refresh }: { refresh: unknown }) {
  const { db, settings } = useAppData();
  const [loaded, setLoaded] = useState<{
    totals: DailyTotals;
    now: Date;
  } | null>(null);

  // shortcut: reads the whole event log; keep daily totals in the db if this gets slow (tens of thousands of reviews).
  useEffect(() => {
    let current = true;
    db.events.toArray().then(
      (events) => {
        if (current)
          setLoaded({ totals: dailyTotals(events), now: new Date() });
      },
      () => {}, // the rest of Today still works
    );
    return () => {
      current = false;
    };
  }, [db, refresh]);

  const { goals, streakFreeze } = settings;
  const shell =
    'mt-3.5 min-h-[104px] rounded-streak bg-surface px-[18px] py-3.5 shadow-button';
  if (!loaded) return <div className={shell} />;

  const { totals, now } = loaded;
  const { days, frozen } = streak({ totals, goals, freeze: streakFreeze, now });
  const today = studyDayStart(now);
  const done = totals.get(today.getTime()) ?? { cards: 0, ms: 0 };
  const monday = weekStart(today);

  return (
    <section aria-label="Streak" className={shell}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-extrabold">
          {days === 0 ? 'No streak yet' : `${days}-day streak`}
        </span>
        <span className="text-[13px] text-muted">
          {`${done.cards} of ${goalOn(goals, today)} cards · ${formatDuration(done.ms)}`}
        </span>
      </div>
      <ul className="mt-3 flex justify-between">
        {Array.from({ length: 7 }, (_, i) => {
          const day = addDays(monday, i);
          const key = day.getTime();
          const met = (totals.get(key)?.cards ?? 0) >= goalOn(goals, day);
          const state = met
            ? 'goal met'
            : frozen.has(key)
              ? 'covered by a freeze'
              : key > today.getTime()
                ? 'to come'
                : 'goal not met';
          const look = met
            ? 'bg-accent text-on-accent'
            : frozen.has(key)
              ? 'bg-accent-soft text-accent-deep'
              : 'border border-line text-muted';
          return (
            <li
              key={key}
              className={`flex size-8 items-center justify-center rounded-tile text-[13px] font-bold ${look}`}
            >
              <span aria-hidden="true">{'MTWTFSS'[i]}</span>
              <span className="sr-only">
                {`${day.toLocaleDateString('en-GB', { weekday: 'long' })}: ${state}`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
