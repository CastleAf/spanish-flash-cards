// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../domain/settings';
import { createSchedulerPool, type SchedulerPool } from '../domain/scheduler';
import type { ReviewLog } from '../domain/types';
import {
  gradeCard,
  markWordKnown,
  undoEvents,
  type ActionContext,
} from './actions';
import {
  backupFileName,
  exportProgress,
  getLastExportAt,
  isBackupDue,
  markExported,
  mergeBackupEvents,
  parseBackup,
  type Backup,
} from './backup';
import { createDb, saveSettings, type AppDb } from './db';

const T = [0, 1, 2, 3, 4].map((m) => new Date(Date.UTC(2026, 10, 12, 9, m)));
const [T0, T1, T2, T3, T4] = T as [Date, Date, Date, Date, Date];
const good = {
  wordId: 'perro-n',
  direction: 'es-en',
  rating: 'good',
  mode: 'daily',
  answerMs: 500,
} as const;

const dbs: AppDb[] = [];
function makeCtx(deviceId: string): ActionContext {
  const db = createDb(`t-${crypto.randomUUID()}`);
  dbs.push(db);
  return { db, pool, deviceId, retention: 0.9 };
}

let pool: SchedulerPool;
let ctx: ActionContext;
beforeEach(async () => {
  pool = createSchedulerPool();
  await pool.ensure([0.9]);
  ctx = makeCtx('dev');
});
afterEach(async () => {
  await Promise.all(dbs.splice(0).map((d) => d.delete()));
});

const NOW = new Date(Date.UTC(2026, 10, 13, 12));

async function exportParsed(c: ActionContext): Promise<Backup> {
  const text = JSON.stringify(
    await exportProgress(c.db, c.deviceId, 'dark', NOW),
  );
  const r = parseBackup(text);
  if (!r.ok) throw new Error(r.error);
  return r.backup;
}

const validEvent: ReviewLog = {
  id: 'e1',
  cardId: 'perro-n:es-en',
  kind: 'review',
  rating: 'good',
  mode: 'daily',
  scheduled: true,
  retention: 0.9,
  answerMs: 100,
  at: '2026-11-13T09:00:00.000Z',
  deviceId: 'dev',
};
function parseWith(events: unknown[], extra: Record<string, unknown> = {}) {
  return parseBackup(
    JSON.stringify({
      app: 'spanish-flash-cards',
      format: 1,
      exportedAt: NOW.toISOString(),
      deviceId: 'dev',
      settings: {},
      theme: 'system',
      events,
      ...extra,
    }),
  );
}

describe('backup', () => {
  it('export holds every event, the settings and the theme', async () => {
    await gradeCard(ctx, { ...good }, T0);
    await markWordKnown(ctx, 'gato-n', 'daily', T1);
    await saveSettings(ctx.db, { newPerDay: 20 });
    const b = await exportProgress(ctx.db, 'dev', 'dark', NOW);
    expect(b).toMatchObject({
      app: 'spanish-flash-cards',
      format: 1,
      exportedAt: NOW.toISOString(),
      deviceId: 'dev',
      theme: 'dark',
      settings: { newPerDay: 20 },
    });
    expect(b.events).toHaveLength(3);
    expect(b.events.map((e) => e.id).sort()).toEqual(
      (await ctx.db.events.toArray()).map((e) => e.id).sort(),
    );
  });

  it('import into an empty db rebuilds cards equal to the source db', async () => {
    // source db: grades + mark-known + undo; export → parse → merge into fresh db → cards deep-equal
    await gradeCard(ctx, { ...good }, T0);
    await gradeCard(ctx, { ...good, wordId: 'gato-n' }, T1);
    const ids = await markWordKnown(ctx, 'casa-n', 'daily', T2);
    await markWordKnown(ctx, 'mesa-n', 'daily', T2);
    await undoEvents(ctx, ids, T3);
    await gradeCard(ctx, { ...good }, T4);
    const backup = await exportParsed(ctx);

    const other = makeCtx('dev2');
    const res = await mergeBackupEvents(other, backup);
    expect(res.added).toBe(await ctx.db.events.count());
    const byId = <T extends { id: string }>(a: T[]) =>
      [...a].sort((x, y) => x.id.localeCompare(y.id));
    expect(byId(await other.db.cards.toArray())).toEqual(
      byId(await ctx.db.cards.toArray()),
    );
  });

  it('importing the same backup twice adds nothing the second time', async () => {
    await gradeCard(ctx, { ...good }, T0);
    const b = await exportParsed(ctx);
    const other = makeCtx('dev2');
    expect(await mergeBackupEvents(other, b)).toEqual({
      added: 1,
      cardsUpdated: 1,
    });
    expect(await mergeBackupEvents(other, b)).toEqual({
      added: 0,
      cardsUpdated: 0,
    });
    expect(await other.db.events.count()).toBe(1);
  });

  it('merging two diverged histories keeps both sides and replays them', async () => {
    await gradeCard(ctx, { ...good }, T0);
    const shared = await exportParsed(ctx);
    const other = makeCtx('dev2');
    await mergeBackupEvents(other, shared);
    await gradeCard(ctx, { ...good }, T2);
    await gradeCard(other, { ...good, wordId: 'gato-n' }, T1);
    await gradeCard(other, { ...good }, T3);

    await mergeBackupEvents(other, await exportParsed(ctx));
    await mergeBackupEvents(ctx, await exportParsed(other));
    expect(await other.db.events.count()).toBe(4);
    expect(await ctx.db.events.count()).toBe(4);
    const byId = <T extends { id: string }>(a: T[]) =>
      [...a].sort((x, y) => x.id.localeCompare(y.id));
    const cards = byId(await other.db.cards.toArray());
    expect(cards).toEqual(byId(await ctx.db.cards.toArray()));
    expect(cards.find((c) => c.id === 'perro-n:es-en')!.fsrs.reps).toBe(3);
    expect(cards.map((c) => c.id)).toContain('gato-n:es-en');
  });

  it.each([
    ['[]', "This file isn't a Spanish Flash Cards backup."],
    ['{"app":"x","format":1}', "This file isn't a Spanish Flash Cards backup."],
    [
      '{"app":"spanish-flash-cards","format":1,"settings":{},"theme":"system"}',
      'This backup has a problem: events is missing.',
    ],
    ['not json', "This file isn't a Spanish Flash Cards backup."],
  ])('parseBackup(%s) → error (Review Focus 4)', (text, msg) =>
    expect(parseBackup(text)).toEqual({ ok: false, error: msg }),
  );

  it('rejects events that are not a list, and a bad theme', () => {
    expect(
      parseBackup(
        '{"app":"spanish-flash-cards","format":1,"theme":"system","events":{}}',
      ),
    ).toEqual({
      ok: false,
      error: 'This backup has a problem: events is not a list.',
    });
    expect(parseWith([], { theme: 'pink' })).toEqual({
      ok: false,
      error: 'This backup has a problem: theme is not valid.',
    });
  });

  it('rejects unknown kinds, a missing rating, out-of-range retention and bad card ids', () => {
    const err = (e: unknown) =>
      (parseWith([validEvent, e]) as { error: string }).error;
    const p = (r: string) => `This backup has a problem: ${r}.`;
    expect(err({ ...validEvent, kind: 'nope' })).toBe(
      p('event 2 has an unknown kind'),
    );
    expect(err({ ...validEvent, rating: 'meh' })).toBe(
      p('event 2 has an unknown rating'),
    );
    expect(err({ ...validEvent, mode: 'x' })).toBe(
      p('event 2 has an unknown mode'),
    );
    expect(err({ ...validEvent, rating: undefined })).toBe(
      p('event 2 is missing its rating'),
    );
    expect(err({ ...validEvent, kind: 'reset' })).toBe(
      p('event 2 should not have a rating'),
    );
    expect(err({ ...validEvent, kind: 'undo', rating: undefined })).toBe(
      p('event 2 is missing what it undoes'),
    );
    expect(err({ ...validEvent, undoes: 'x' })).toBe(p('event 2 is malformed'));
    expect(err({ ...validEvent, retention: 0.5 })).toBe(
      p('event 2 has a retention out of range'),
    );
    expect(err({ ...validEvent, retention: 1 })).toBe(
      p('event 2 has a retention out of range'),
    );
    expect(err({ ...validEvent, cardId: 'perro-n' })).toBe(
      p('event 2 has a bad card id'),
    );
    expect(err({ ...validEvent, at: 'yesterday' })).toBe(
      p('event 2 has a bad date'),
    );
    expect(err({ ...validEvent, answerMs: '5' })).toBe(
      p('event 2 is malformed'),
    );
    expect(err({ ...validEvent, scheduled: 1 })).toBe(
      p('event 2 is malformed'),
    );
    expect(err(null)).toBe(p('event 2 is malformed'));
    expect(parseWith([validEvent]).ok).toBe(true);
  });

  it('normalises a non-canonical at', () => {
    const r = parseWith([{ ...validEvent, at: '2026-11-13T10:00:00+01:00' }]);
    expect(r.ok && r.backup.events[0]!.at).toBe('2026-11-13T09:00:00.000Z');
  });

  it('a backup is due 14 days after the last one, or after the first answer', async () => {
    const after = (days: number) => new Date(T0.getTime() + days * 86_400_000);
    expect(await isBackupDue(ctx.db, T0)).toBe(false);
    await gradeCard(ctx, { ...good }, T0);
    expect(await isBackupDue(ctx.db, after(13))).toBe(false);
    expect(await isBackupDue(ctx.db, after(14))).toBe(true);
    await markExported(ctx.db, after(14));
    expect(await isBackupDue(ctx.db, after(20))).toBe(false);
    expect(await isBackupDue(ctx.db, after(28))).toBe(true);
  });

  it('normalises missing settings instead of rejecting', () => {
    const r = parseBackup(
      '{"app":"spanish-flash-cards","format":1,"theme":"light","events":[]}',
    );
    expect(r.ok && r.backup.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('a failure inside the merge writes nothing', async () => {
    await gradeCard(ctx, { ...good }, T0);
    const b = await exportParsed(ctx);
    const other = makeCtx('dev2');
    const broken: ActionContext = {
      ...other,
      pool: {
        ensure: async () => {},
        get: () => {
          throw new Error('boom');
        },
      },
    };
    await expect(mergeBackupEvents(broken, b)).rejects.toThrow('boom');
    expect(await other.db.events.count()).toBe(0);
    expect(await other.db.cards.count()).toBe(0);
  });

  it('markExported / getLastExportAt round-trip; backupFileName uses the local date', async () => {
    expect(await getLastExportAt(ctx.db)).toBeNull();
    await markExported(ctx.db, NOW);
    expect(await getLastExportAt(ctx.db)).toBe(NOW.toISOString());
    expect(backupFileName(new Date(2026, 0, 5, 23, 59))).toBe(
      'spanish-flash-cards-2026-01-05.json',
    );
  });
});
