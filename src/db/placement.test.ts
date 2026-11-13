// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createSchedulerPool } from '../domain/scheduler';
import { makeWord } from '../test/fixtures';
import { gradeCard, type ActionContext } from './actions';
import { createDb, type AppDb } from './db';
import { loadPlacementBatch } from './placement';

const words = Array.from({ length: 5 }, (_, i) =>
  makeWord(`palabra${i}`, i + 1),
);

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

it('loadPlacementBatch skips words with progress', async () => {
  await gradeCard(
    ctx,
    {
      wordId: words[0]!.id,
      direction: 'es-en',
      rating: 'good',
      mode: 'daily',
      answerMs: 0,
    },
    new Date(2026, 10, 12, 10, 0),
  );
  const batch = await loadPlacementBatch(db, words);
  expect(batch[0]!.id).toBe(words[1]!.id);
  expect(batch).toHaveLength(4);
  expect(await loadPlacementBatch(db, words, 2)).toHaveLength(2);
});
