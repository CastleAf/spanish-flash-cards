import { liveEvents } from './replay.ts';
import { buildDailySession } from './session.ts';
import type { Settings } from './settings.ts';
import { studyDayEnd, studyDayStart } from './studyDay.ts';
import type { CardState, ReviewLog, Word } from './types.ts';

export interface TodayStats {
  reviewed: number;
  newWords: number;
  rememberedPct: number | null;
}

export function todayStats(input: {
  cards: readonly CardState[];
  todayEvents: readonly ReviewLog[];
  now: Date;
}): TodayStats {
  const startIso = studyDayStart(input.now).toISOString();
  // liveEvents is sorted by (at, id), so the first one seen per card is its first review.
  const firstRating = new Map<string, ReviewLog['rating']>();
  for (const e of liveEvents(input.todayEvents)) {
    if (e.kind !== 'review' || !e.scheduled || e.at < startIso) continue;
    if (!firstRating.has(e.cardId)) firstRating.set(e.cardId, e.rating);
  }
  const reviewed = firstRating.size;
  const remembered = [...firstRating.values()].filter(
    (r) => r === 'good' || r === 'easy',
  ).length;
  const newWords = input.cards.filter(
    (c) =>
      c.direction === 'es-en' &&
      c.introducedAt !== undefined &&
      c.introducedAt >= startIso,
  ).length;
  return {
    reviewed,
    newWords,
    rememberedPct:
      reviewed === 0 ? null : Math.round((100 * remembered) / reviewed),
  };
}

export interface TomorrowPreview {
  reviews: number;
  newCards: number;
}

export function tomorrowPreview(input: {
  words: readonly Word[];
  cards: readonly CardState[];
  settings: Settings;
  now: Date;
}): TomorrowPreview {
  const { counts } = buildDailySession({
    words: input.words,
    cards: input.cards,
    todayEvents: [],
    settings: input.settings,
    now: studyDayEnd(input.now),
  });
  return {
    reviews: counts.reviews,
    newCards: counts.newWords + counts.production,
  };
}
