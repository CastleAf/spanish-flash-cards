// @vitest-environment node
import { expect, it } from 'vitest';
import { makeCard, makeWord } from '../test/fixtures';
import { endlessBatch, practiceBatch } from './practice';

const words = Array.from({ length: 30 }, (_, i) => makeWord(`w${i}`, i + 1));

it('picks distinct random words, never suspended ones', () => {
  const off = makeCard({
    wordId: words[0]!.id,
    state: 2,
    dueAt: new Date(2026, 10, 20),
    suspended: true,
  });
  const cards = new Map([[off.id, off]]);
  const batch = practiceBatch(words, cards, () => 0.999);
  expect(new Set(batch.map((q) => q.cardId)).size).toBe(20);
  const few = practiceBatch(words.slice(0, 5), cards, () => 0);
  expect(few.map((q) => q.word.id)).toEqual(words.slice(1, 5).map((w) => w.id));
});

it('endless: only studied words, weaker ones first at equal luck, minus the skipped', () => {
  const studied = [
    [1, 30],
    [2, 0],
    [3, 180],
    [4, 5],
  ].map(([i, scheduledDays]) =>
    makeCard({
      wordId: words[i!]!.id,
      state: 2,
      dueAt: new Date(2026, 10, 20),
      scheduledDays,
    }),
  );
  const cards = new Map(studied.map((c) => [c.id, c]));
  const batch = (skip?: Set<string>) =>
    endlessBatch(words, cards, () => 0.5, skip).map((q) => q.word.id);
  expect(batch()).toEqual([2, 4, 1, 3].map((i) => words[i]!.id));
  expect(batch(new Set([words[2]!.id]))).not.toContain(words[2]!.id);
});
