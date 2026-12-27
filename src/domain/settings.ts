/** A daily goal, in effect from the study day starting at `from` (ISO; '' = always). */
export interface Goal {
  from: string;
  cards: number;
}

export interface Settings {
  newPerDay: number;
  maxReviews: number | null;
  retention: number;
  autoplay: boolean;
  /** Type the Spanish of EN→ES cards in the daily review instead of swiping. */
  typeInReview: boolean;
  strictAccents: boolean;
  requireArticle: boolean;
  /** Oldest first, never empty; the first is `from: ''`. The last is the current goal. */
  goals: Goal[];
  /** Lets one missed day per week pass without ending the streak. */
  streakFreeze: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 10,
  maxReviews: null,
  retention: 0.9,
  autoplay: true,
  typeInReview: false,
  strictAccents: false,
  requireArticle: false,
  goals: [{ from: '', cards: 10 }],
  streakFreeze: true,
};

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function normalizeGoals(value: unknown): Goal[] {
  const goals = (Array.isArray(value) ? (value as unknown[]) : [])
    .filter(
      (g): g is Goal =>
        typeof g === 'object' &&
        g !== null &&
        typeof (g as Goal).from === 'string' &&
        Number.isFinite((g as Goal).cards),
    )
    .map((g) => ({
      from: g.from,
      cards: Math.round(clampNumber(g.cards, 5, 200, 10)),
    }))
    .sort((a, b) => (a.from < b.from ? -1 : 1));
  return goals[0]?.from === '' ? goals : [...DEFAULT_SETTINGS.goals, ...goals];
}

export function normalizeSettings(input: unknown): Settings {
  const raw: Record<string, unknown> =
    typeof input === 'object' && input !== null
      ? (input as Record<string, unknown>)
      : {};
  const flag = (
    key:
      | 'autoplay'
      | 'typeInReview'
      | 'strictAccents'
      | 'requireArticle'
      | 'streakFreeze',
  ): boolean => {
    const value = raw[key];
    return typeof value === 'boolean' ? value : DEFAULT_SETTINGS[key];
  };
  return {
    newPerDay: Math.round(
      clampNumber(raw.newPerDay, 0, 50, DEFAULT_SETTINGS.newPerDay),
    ),
    maxReviews:
      typeof raw.maxReviews === 'number' && Number.isFinite(raw.maxReviews)
        ? Math.round(clampNumber(raw.maxReviews, 0, 9999, 0))
        : null,
    retention:
      Math.round(
        clampNumber(raw.retention, 0.8, 0.95, DEFAULT_SETTINGS.retention) * 100,
      ) / 100,
    autoplay: flag('autoplay'),
    typeInReview: flag('typeInReview'),
    strictAccents: flag('strictAccents'),
    requireArticle: flag('requireArticle'),
    goals: normalizeGoals(raw.goals),
    streakFreeze: flag('streakFreeze'),
  };
}
