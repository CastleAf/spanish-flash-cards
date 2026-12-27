import { BACKUP_REMINDER_DAYS } from '../domain/constants';
import { parseCardId } from '../domain/ids';
import { normalizeSettings, type Settings } from '../domain/settings';
import type { EventKind, Rating, ReviewLog, StudyMode } from '../domain/types';
import type { ThemePreference } from '../design/theme';
import { rebuildCards, type ActionContext } from './actions';
import { getSettings, type AppDb } from './db';

export interface Backup {
  app: 'spanish-flash-cards';
  format: 1;
  exportedAt: string;
  deviceId: string;
  settings: Settings;
  theme: ThemePreference;
  events: ReviewLog[];
}

export type ParseResult =
  { ok: true; backup: Backup } | { ok: false; error: string };

const KINDS: readonly EventKind[] = [
  'review',
  'mark-known',
  'reset',
  'suspend',
  'unsuspend',
  'undo',
];
const RATINGS: readonly Rating[] = ['again', 'good', 'easy'];
const MODES: readonly StudyMode[] = [
  'daily',
  'endless',
  'topic',
  'typed',
  'mc',
  'listening',
  'placement',
  'manual',
];
const THEMES: readonly string[] = ['light', 'dark', 'system'];

const NOT_A_BACKUP = "This file isn't a Spanish Flash Cards backup.";

export async function exportProgress(
  db: AppDb,
  deviceId: string,
  theme: ThemePreference,
  now: Date,
): Promise<Backup> {
  return {
    app: 'spanish-flash-cards',
    format: 1,
    exportedAt: now.toISOString(),
    deviceId,
    settings: await getSettings(db),
    theme,
    events: await db.events.toArray(),
  };
}

const two = (n: number) => String(n).padStart(2, '0');

export function backupFileName(now: Date): string {
  return `spanish-flash-cards-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}

class Problem extends Error {}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseEvent(raw: unknown, n: number): ReviewLog {
  const fail = (why: string): never => {
    throw new Problem(`event ${n} ${why}`);
  };
  if (!isRecord(raw)) return fail('is malformed');
  const { id, cardId, kind, rating, undoes, mode, scheduled, retention } = raw;
  const { answerMs, at, deviceId } = raw;
  if (
    typeof id !== 'string' ||
    typeof cardId !== 'string' ||
    typeof kind !== 'string' ||
    typeof mode !== 'string' ||
    typeof scheduled !== 'boolean' ||
    typeof retention !== 'number' ||
    typeof answerMs !== 'number' ||
    typeof at !== 'string' ||
    typeof deviceId !== 'string' ||
    (rating !== undefined && typeof rating !== 'string') ||
    (undoes !== undefined && typeof undoes !== 'string')
  ) {
    return fail('is malformed');
  }
  if (!KINDS.includes(kind as EventKind)) return fail('has an unknown kind');
  if (rating !== undefined && !RATINGS.includes(rating as Rating)) {
    return fail('has an unknown rating');
  }
  if (!MODES.includes(mode as StudyMode)) return fail('has an unknown mode');
  if (kind === 'review' && rating === undefined) {
    return fail('is missing its rating');
  }
  if (kind !== 'review' && rating !== undefined) {
    return fail('should not have a rating');
  }
  if (kind === 'undo' && undoes === undefined) {
    return fail('is missing what it undoes');
  }
  if (kind !== 'undo' && undoes !== undefined) return fail('is malformed');
  if (!(retention >= 0.7 && retention <= 0.99)) {
    return fail('has a retention out of range');
  }
  try {
    parseCardId(cardId);
  } catch {
    return fail('has a bad card id');
  }
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return fail('has a bad date');
  const event: ReviewLog = {
    id,
    cardId,
    kind: kind as EventKind,
    mode: mode as StudyMode,
    scheduled,
    retention,
    answerMs,
    at: date.toISOString(),
    deviceId,
  };
  if (rating !== undefined) event.rating = rating as Rating;
  if (undoes !== undefined) event.undoes = undoes;
  return event;
}

export function parseBackup(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: NOT_A_BACKUP };
  }
  if (
    !isRecord(data) ||
    data.app !== 'spanish-flash-cards' ||
    data.format !== 1
  ) {
    return { ok: false, error: NOT_A_BACKUP };
  }
  try {
    if (!('events' in data)) throw new Problem('events is missing');
    if (!Array.isArray(data.events)) throw new Problem('events is not a list');
    const events = data.events.map((e, i) => parseEvent(e, i + 1));
    if (typeof data.theme !== 'string' || !THEMES.includes(data.theme)) {
      throw new Problem('theme is not valid');
    }
    return {
      ok: true,
      backup: {
        app: 'spanish-flash-cards',
        format: 1,
        exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
        deviceId: typeof data.deviceId === 'string' ? data.deviceId : '',
        settings: normalizeSettings(data.settings),
        theme: data.theme as ThemePreference,
        events,
      },
    };
  } catch (e) {
    if (e instanceof Problem) {
      return { ok: false, error: `This backup has a problem: ${e.message}.` };
    }
    throw e;
  }
}

/** Adds the backup's unseen events and rebuilds the cards they touch, in one transaction. */
export async function mergeBackupEvents(
  ctx: ActionContext,
  backup: Backup,
): Promise<{ added: number; cardsUpdated: number }> {
  const have = await ctx.db.events.bulkGet(backup.events.map((e) => e.id));
  const affected = [
    ...new Set(backup.events.filter((_, i) => !have[i]).map((e) => e.cardId)),
  ];
  const added = await rebuildCards(ctx, affected, backup.events);
  return { added, cardsUpdated: added === 0 ? 0 : affected.length };
}

export async function markExported(db: AppDb, now: Date): Promise<void> {
  await db.meta.put({ key: 'lastExportAt', value: now.toISOString() });
}

/** No export in the last 14 days, counted from the first answer if there never was one. */
export async function isBackupDue(db: AppDb, now: Date): Promise<boolean> {
  const since =
    (await getLastExportAt(db)) ?? (await db.events.orderBy('at').first())?.at;
  return (
    since !== undefined &&
    now.getTime() - Date.parse(since) >= BACKUP_REMINDER_DAYS * 86_400_000
  );
}

export async function getLastExportAt(db: AppDb): Promise<string | null> {
  const value = (await db.meta.get('lastExportAt'))?.value;
  return typeof value === 'string' ? value : null;
}
