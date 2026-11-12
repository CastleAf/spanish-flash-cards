// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cardIdOf, DIRECTIONS, parseCardId, siblingOf } from './ids.ts';

describe('card ids', () => {
  it('builds and parses ids', () => {
    expect(cardIdOf('perro-n', 'es-en')).toBe('perro-n:es-en');
    expect(parseCardId('banco-n-2:en-es')).toEqual({
      wordId: 'banco-n-2',
      direction: 'en-es',
    });
  });

  it('finds the sibling card', () => {
    expect(siblingOf('perro-n:es-en')).toBe('perro-n:en-es');
    expect(siblingOf('perro-n:en-es')).toBe('perro-n:es-en');
  });

  it('rejects malformed ids', () => {
    expect(() => parseCardId('perro-n')).toThrow();
    expect(() => parseCardId('perro-n:xx-yy')).toThrow();
  });

  it('lists both directions', () => {
    expect(DIRECTIONS).toEqual(['es-en', 'en-es']);
  });
});
