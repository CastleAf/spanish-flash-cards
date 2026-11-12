import { DefaultScheduler } from 'ts-fsrs';
import type { Rating } from './types';

export type Scheduler = DefaultScheduler;

export interface SchedulerPool {
  ensure(retentions: Iterable<number>): Promise<void>;
  get(retention: number): Scheduler;
}

export function createSchedulerPool(): SchedulerPool {
  const schedulers = new Map<number, Scheduler>();
  return {
    async ensure(retentions) {
      for (const r of new Set(retentions)) {
        if (!schedulers.has(r)) {
          schedulers.set(
            r,
            await DefaultScheduler({ desiredRetention: r, enableFuzz: true }),
          );
        }
      }
    },
    get(retention) {
      const s = schedulers.get(retention);
      if (!s)
        throw new Error(`Scheduler for retention ${retention} not loaded`);
      return s;
    },
  };
}

export function toGrade(rating: Rating): 1 | 3 | 4 {
  return rating === 'again' ? 1 : rating === 'good' ? 3 : 4;
}
