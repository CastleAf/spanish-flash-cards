export interface Settings {
  newPerDay: number;
  maxReviews: number | null;
  retention: number;
  autoplay: boolean;
  /** Type the Spanish of EN→ES cards in the daily review instead of swiping. */
  typeInReview: boolean;
  strictAccents: boolean;
  requireArticle: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 10,
  maxReviews: null,
  retention: 0.9,
  autoplay: true,
  typeInReview: false,
  strictAccents: false,
  requireArticle: false,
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

export function normalizeSettings(input: unknown): Settings {
  const raw: Record<string, unknown> =
    typeof input === 'object' && input !== null
      ? (input as Record<string, unknown>)
      : {};
  const flag = (
    key: 'autoplay' | 'typeInReview' | 'strictAccents' | 'requireArticle',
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
  };
}
