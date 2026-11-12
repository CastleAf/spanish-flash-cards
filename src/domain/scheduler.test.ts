// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Rating } from './types';
import { createSchedulerPool, toGrade } from './scheduler';

describe('scheduler pool', () => {
  it('get() throws for a retention that was not ensured', () => {
    expect(() => createSchedulerPool().get(0.9)).toThrow(/0\.9/);
  });
  it('different retentions give different intervals', async () => {
    const pool = createSchedulerPool();
    await pool.ensure([0.8, 0.95]);
    const at = new Date('2026-11-12T09:00:00Z');
    const due = (r: number) => {
      const s = pool.get(r);
      return s
        .review({
          card: s.newCard({ now: at, cardId: 'x:es-en' }),
          grade: toGrade('good'),
          now: at,
        })
        .card.dueAt.getTime();
    };
    expect(due(0.8)).toBeGreaterThan(due(0.95));
  });
  it('maps ratings', () =>
    expect((['again', 'good', 'easy'] as Rating[]).map(toGrade)).toEqual([
      1, 3, 4,
    ]));
});
