// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeCard, makeWord } from '../test/fixtures';
import { placementBatch } from './placement';

const words = Array.from({ length: 60 }, (_, i) =>
  makeWord(`w${String(i + 1).padStart(2, '0')}`, i + 1),
);
const due = new Date(2026, 10, 20);

describe('placementBatch', () => {
  it('returns the next words with no progress, by frequency, up to size', () => {
    const cards = [
      makeCard({ wordId: words[0]!.id, state: 2, dueAt: due }),
      makeCard({
        wordId: words[1]!.id,
        direction: 'en-es',
        state: 2,
        dueAt: due,
      }),
    ];
    expect(placementBatch(words, cards).map((w) => w.freqRank)[0]).toBe(3);
    expect(placementBatch(words, cards)).toHaveLength(50);
    expect(placementBatch(words, cards, 5)).toHaveLength(5);
  });

  it('sorts by freqRank regardless of input order', () => {
    const shuffled = [...words].reverse();
    expect(placementBatch(shuffled, [], 3).map((w) => w.freqRank)).toEqual([
      1, 2, 3,
    ]);
  });
});
