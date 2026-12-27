// @vitest-environment node
import { expect, it } from 'vitest';
import { makeCard, makeWord } from '../test/fixtures';
import { practiceBatch } from './practice';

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
  const all = practiceBatch(words, cards, () => 0, 100).map((q) => q.word.id);
  expect(all).toHaveLength(29);
  expect(all).not.toContain(words[0]!.id);
});
