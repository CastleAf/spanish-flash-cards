// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSchedulerPool } from '../domain/scheduler';
import { makeWord } from '../test/fixtures';
import { gradeCard, type ActionContext } from './actions';
import { createDb, type AppDb } from './db';
import { loadDailySession, loadTodaySummary } from './dailySession';

const words = Array.from({ length: 30 }, (_, i) =>
  makeWord(`palabra${i}`, i + 1),
);
const NOW = new Date(2026, 10, 12, 10, 0);

let db: AppDb;
let ctx: ActionContext;
beforeEach(async () => {
  db = createDb(`t-${crypto.randomUUID()}`);
  const pool = createSchedulerPool();
  await pool.ensure([0.9]);
  ctx = { db, pool, deviceId: 'dev', retention: 0.9 };
});
afterEach(async () => {
  await db.delete();
});

const grade = (wordId: string, now: Date) =>
  gradeCard(
    ctx,
    { wordId, direction: 'es-en', rating: 'good', mode: 'daily', answerMs: 0 },
    now,
  );

describe('loadDailySession', () => {
  it('a graded card leaves the queue and buries nothing else; doneToday counts it', async () => {
    await grade(words[0]!.id, NOW);
    const s = await loadDailySession(db, words, NOW);
    expect(s.queue.some((q) => q.word.id === words[0]!.id)).toBe(false);
    expect(s.newToday).toBe(1);
    expect(s.doneToday).toBe(1);
    expect(s.queue.filter((q) => q.isNew)).toHaveLength(9);
  });

  it('ignores events from before the study day started', async () => {
    await grade(words[0]!.id, new Date(2026, 10, 11, 10, 0));
    const s = await loadDailySession(db, words, NOW);
    expect(s.doneToday).toBe(0);
  });
});

describe('loadTodaySummary', () => {
  it('returns session, stats and tomorrow in one read', async () => {
    await grade(words[0]!.id, NOW);
    const summary = await loadTodaySummary(db, words, NOW);
    expect(summary.stats.reviewed).toBe(1);
    expect(summary.session.counts.newWords).toBe(9);
    expect(summary.tomorrow.newCards).toBeGreaterThanOrEqual(9);
  });
});
