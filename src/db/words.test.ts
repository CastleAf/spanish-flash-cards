// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSchedulerPool } from '../domain/scheduler';
import { gradeCard, markWordKnown, type ActionContext } from './actions';
import { createDb, type AppDb } from './db';
import { loadCardMap, loadWordDetail } from './words';

const T0 = new Date(Date.UTC(2026, 10, 12, 9, 0));
const T1 = new Date(Date.UTC(2026, 10, 12, 9, 1));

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

describe('word queries', () => {
  it('loadCardMap and loadWordDetail return both cards and their events', async () => {
    await markWordKnown(ctx, 'perro-n', 'manual', T0);
    await gradeCard(
      ctx,
      {
        wordId: 'gato-n',
        direction: 'es-en',
        rating: 'good',
        mode: 'daily',
        answerMs: 0,
      },
      T1,
    );
    const map = await loadCardMap(db);
    expect([...map.keys()].sort()).toEqual([
      'gato-n:es-en',
      'perro-n:en-es',
      'perro-n:es-en',
    ]);
    const d = await loadWordDetail(db, 'perro-n');
    expect(d.esEn?.id).toBe('perro-n:es-en');
    expect(d.enEs?.id).toBe('perro-n:en-es');
    expect(d.events).toHaveLength(2);
    const none = await loadWordDetail(db, 'nada-n');
    expect(none).toEqual({ events: [] });
  });
});
