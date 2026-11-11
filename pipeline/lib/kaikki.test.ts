import { describe, expect, test } from 'vitest';
import { FIXTURE } from './kaikki.fixture.ts';
import { buildLexicon } from './kaikki.ts';

describe('buildLexicon', () => {
  test('builds headwords with POS, gender and forms', async () => {
    const lex = await buildLexicon(FIXTURE);
    expect(lex.headwords.get('perro')).toMatchObject({
      pos: ['noun', 'adj'],
      gender: 'm',
      forms: { plural: 'perros', fem: 'perra' },
      inflections: ['perros', 'perra', 'perras'],
    });
    expect(lex.headwords.get('agua')).toMatchObject({
      pos: ['noun'],
      gender: 'f',
    });
    expect(lex.headwords.get('estudiante')?.gender).toBe('mf');
    expect(lex.headwords.has('Madrid')).toBe(false);
    expect(lex.headwords.has('fue')).toBe(false);
    expect(lex.headwords.has('dog')).toBe(false);
    expect(lex.lemmasOfForm.get('fue')).toEqual(['ir', 'ser']);
    expect(lex.lemmasOfForm.get('agua')).toEqual(['aguar']);
    expect(lex.lemmasOfForm.get('perros')).toEqual(['perro']);
  });

  test('caps glosses at 120 characters and 4 per POS', async () => {
    const lex = await buildLexicon(FIXTURE);
    expect(lex.headwords.get('perro')?.glosses.adj?.[0]).toHaveLength(120);
    const many = await buildLexicon([
      {
        word: 'a',
        pos: 'noun',
        lang_code: 'es',
        senses: Array.from({ length: 6 }, (_, i) => ({ glosses: [`g${i}`] })),
      },
    ]);
    expect(many.headwords.get('a')?.glosses.noun).toEqual([
      'g0',
      'g1',
      'g2',
      'g3',
    ]);
  });

  test('accepts an async iterable', async () => {
    async function* gen() {
      yield* FIXTURE;
    }
    const lex = await buildLexicon(gen());
    expect(lex.headwords.has('perro')).toBe(true);
  });
});
