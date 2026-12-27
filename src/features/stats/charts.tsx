import { useState, type PointerEvent } from 'react';
import {
  addDays,
  goalOn,
  weekStart,
  type DailyTotals,
} from '../../domain/progress';
import type { Goal } from '../../domain/settings';

const WEEKS = 18;
const count = (n: number, noun: string) =>
  `${n.toLocaleString('en-GB')} ${noun}${n === 1 ? '' : 's'}`;
const dateLabel = (day: Date) =>
  day.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

/** The `data-i` of the mark under the finger or pointer; a touch keeps its mark after lifting. */
function useScrub() {
  const [index, setIndex] = useState<number | null>(null);
  const pick = (e: PointerEvent) => {
    const mark = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>('[data-i]');
    if (mark) setIndex(Number(mark.dataset.i));
  };
  return { index, bind: { onPointerDown: pick, onPointerMove: pick } };
}

const SHADES = [
  { look: 'bg-line', label: 'None' },
  { look: 'bg-primary/35', label: 'Some' },
  { look: 'bg-primary/70', label: 'Goal met' },
  { look: 'bg-primary', label: 'Twice the goal' },
] as const;

/** Cards answered per day, one column per week. */
export function Heatmap({
  totals,
  goals,
  today,
}: {
  totals: DailyTotals;
  goals: readonly Goal[];
  today: Date;
}) {
  const { index, bind } = useScrub();
  const first = addDays(weekStart(today), -7 * (WEEKS - 1));
  const days = Array.from({ length: WEEKS * 7 }, (_, i) => {
    const day = addDays(first, i);
    return { day, cards: totals.get(day.getTime())?.cards ?? 0 };
  }).filter(({ day }) => day <= today);
  const sum = days.reduce((n, d) => n + d.cards, 0);
  const active = days.filter((d) => d.cards > 0).length;
  const summary = `${count(sum, 'card')} on ${count(active, 'day')}`;
  const picked = index === null ? undefined : days[index];

  return (
    <>
      <p role="status" className="text-[13px] text-muted">
        {picked
          ? `${dateLabel(picked.day)}: ${count(picked.cards, 'card')}`
          : summary}
      </p>
      <div
        role="img"
        aria-label={`Cards per day over ${WEEKS} weeks: ${summary}`}
        className="grid touch-pan-y grid-flow-col grid-rows-7"
        style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}
        {...bind}
      >
        {days.map(({ day, cards }, i) => {
          const goal = goalOn(goals, day);
          const shade =
            cards === 0 ? 0 : cards < goal ? 1 : cards < 2 * goal ? 2 : 3;
          return (
            // The gap is inside the cell, so every point of the grid hits a day.
            <span key={i} data-i={i} className="aspect-square p-px">
              <span
                className={`block size-full rounded-[4px] ${SHADES[shade].look} ${i === index ? 'outline-2 outline-accent-deep' : ''}`}
              />
            </span>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted">
        {SHADES.map(({ look, label }) => (
          <li key={label} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`size-3 rounded-[4px] ${look}`}
            />
            {label}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Reviews due per day, from today. */
export function Forecast({
  counts,
  today,
}: {
  counts: readonly number[];
  today: Date;
}) {
  const { index, bind } = useScrub();
  const max = Math.max(...counts, 1);
  const summary = `${count(
    counts.reduce((a, b) => a + b, 0),
    'review',
  )} due`;
  const name = (i: number) =>
    i === 0 ? 'Today' : dateLabel(addDays(today, i));
  return (
    <>
      <p role="status" className="text-[13px] text-muted">
        {index === null
          ? `${summary}, not counting new words`
          : `${name(index)}: ${count(counts[index]!, 'review')}`}
      </p>
      <div
        role="img"
        aria-label={`Reviews due over ${counts.length} days: ${summary}, at most ${max} in a day`}
        className="flex h-24 touch-pan-y items-end border-b border-line"
        {...bind}
      >
        {counts.map((n, i) => (
          <span
            key={i}
            data-i={i}
            className="flex h-full min-w-0 flex-1 items-end px-px"
          >
            <span
              className={`w-full rounded-t-[4px] ${i === index ? 'bg-accent-deep' : 'bg-primary'}`}
              style={{ height: n === 0 ? 0 : `max(3px, ${(100 * n) / max}%)` }}
            />
          </span>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="flex justify-between text-[12px] text-muted"
      >
        <span>Today</span>
        <span>{dateLabel(addDays(today, counts.length - 1))}</span>
      </div>
    </>
  );
}
