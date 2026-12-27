import type { Goal } from './settings';
import { liveEvents } from './replay';
import { studyDayStart } from './studyDay';
import type { CardState, ReviewLog, Word } from './types';
import { wordStatus, type CardMap } from './words';

const DAY_MS = 86_400_000;
/** A card left open on the table is not study time. */
const MAX_ANSWER_MS = 60_000;

export interface DayTotal {
  cards: number;
  ms: number;
}
/** Keyed by the start of the study day (`studyDayStart(…).getTime()`). */
export type DailyTotals = ReadonlyMap<number, DayTotal>;

export function addDays(day: Date, n: number): Date {
  const d = new Date(day);
  d.setDate(d.getDate() + n);
  return d;
}

/** The Monday of the study day's week. */
export const weekStart = (day: Date): Date =>
  addDays(day, -((day.getDay() + 6) % 7));

/** Every answered card counts, practice included. */
export function dailyTotals(events: readonly ReviewLog[]): DailyTotals {
  const totals = new Map<number, DayTotal>();
  for (const e of liveEvents(events)) {
    if (e.kind !== 'review') continue;
    const key = studyDayStart(new Date(e.at)).getTime();
    const day = totals.get(key) ?? { cards: 0, ms: 0 };
    day.cards++;
    day.ms += Math.min(e.answerMs, MAX_ANSWER_MS);
    totals.set(key, day);
  }
  return totals;
}

export const goalOn = (goals: readonly Goal[], day: Date): number =>
  goals.findLast((g) => g.from <= day.toISOString())!.cards;

/** Sets the goal from today on, so past days keep the goal they had. */
export function withGoal(
  goals: readonly Goal[],
  cards: number,
  now: Date,
): Goal[] {
  const from = studyDayStart(now).toISOString();
  return [...goals.filter((g) => g.from < from), { from, cards }];
}

export interface Streak {
  days: number;
  /** Starts of the missed days a freeze covered. */
  frozen: ReadonlySet<number>;
}

/** Days in a row that met their goal. Today only adds; a freeze covers one missed day per week (Monday to Sunday). */
export function streak(input: {
  totals: DailyTotals;
  goals: readonly Goal[];
  freeze: boolean;
  now: Date;
}): Streak {
  const { totals, goals, freeze } = input;
  const today = studyDayStart(input.now);
  const usedWeeks = new Set<number>();
  const frozen = new Set<number>();
  let gap: number[] = []; // covers nothing until an earlier day met its goal
  let days = 0;
  for (let day = today; ; day = addDays(day, -1)) {
    const key = day.getTime();
    if ((totals.get(key)?.cards ?? 0) >= goalOn(goals, day)) {
      days++;
      gap.forEach((k) => frozen.add(k));
      gap = [];
    } else if (day !== today) {
      const week = weekStart(day).getTime();
      if (!freeze || usedWeeks.has(week)) return { days, frozen };
      usedWeeks.add(week);
      gap.push(key);
    }
  }
}

/** Of the scheduled reviews in the last `days` days, how many were remembered. Counts a card's first review of a day, and only if it was introduced on an earlier day. */
export function trueRetention(
  events: readonly ReviewLog[],
  now: Date,
  days = 30,
): { reviews: number; remembered: number } {
  const since = addDays(studyDayStart(now), 1 - days).toISOString();
  const lastDay = new Map<string, number>();
  let reviews = 0;
  let remembered = 0;
  for (const e of liveEvents(events)) {
    if (e.kind === 'reset') lastDay.delete(e.cardId);
    if (e.kind !== 'mark-known' && !(e.kind === 'review' && e.scheduled))
      continue;
    const day = studyDayStart(new Date(e.at)).getTime();
    const last = lastDay.get(e.cardId);
    if (
      e.kind === 'review' &&
      last !== undefined &&
      last < day &&
      e.at >= since
    ) {
      reviews++;
      if (e.rating !== 'again') remembered++;
    }
    lastDay.set(e.cardId, day);
  }
  return { reviews, remembered };
}

/** Reviews due on each of the next `days` study days; overdue ones count today. */
export function forecast(
  words: readonly Word[],
  cards: readonly CardState[],
  now: Date,
  days = 30,
): number[] {
  const today = studyDayStart(now).getTime();
  const wordIds = new Set(words.map((w) => w.id));
  const counts = Array<number>(days).fill(0);
  for (const c of cards) {
    if (c.suspended || c.fsrs.state === 0 || !wordIds.has(c.wordId)) continue;
    // Rounded, because a day with a clock change is not 24 hours long.
    const day = Math.round(
      (studyDayStart(c.fsrs.dueAt).getTime() - today) / DAY_MS,
    );
    if (day < days) counts[Math.max(0, day)]!++;
  }
  return counts;
}

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

export function knownByLevel(
  words: readonly Word[],
  cards: CardMap,
): { level: Word['cefr']; known: number; total: number }[] {
  return LEVELS.map((level) => {
    const all = words.filter((w) => w.cefr === level);
    return {
      level,
      known: all.filter((w) => wordStatus(w, cards) === 'known').length,
      total: all.length,
    };
  });
}

/** "<1 min", "18 min", "2 h 5 min". */
export function formatDuration(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return ms > 0 ? '<1 min' : '0 min';
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}
