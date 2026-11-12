export interface Settings {
  newPerDay: number;
  maxReviews: number | null;
  retention: number;
  autoplay: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 10,
  maxReviews: null,
  retention: 0.9,
  autoplay: true,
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
  const maxReviews =
    raw.maxReviews === null
      ? null
      : Math.round(
          clampNumber(
            raw.maxReviews,
            0,
            9999,
            DEFAULT_SETTINGS.maxReviews ?? 0,
          ),
        );
  return {
    newPerDay: Math.round(
      clampNumber(raw.newPerDay, 0, 50, DEFAULT_SETTINGS.newPerDay),
    ),
    maxReviews:
      raw.maxReviews === undefined ? DEFAULT_SETTINGS.maxReviews : maxReviews,
    retention:
      Math.round(
        clampNumber(raw.retention, 0.8, 0.95, DEFAULT_SETTINGS.retention) * 100,
      ) / 100,
    autoplay:
      typeof raw.autoplay === 'boolean'
        ? raw.autoplay
        : DEFAULT_SETTINGS.autoplay,
  };
}
