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

  test('drops template-marker forms', async () => {
    const lex = await buildLexicon([
      {
        word: 'hablar',
        pos: 'verb',
        lang_code: 'es',
        forms: [
          { form: 'es-conj', tags: ['table-tags'] },
          { form: 'irregular', tags: ['inflection-template'] },
          { form: '-', tags: ['class'] },
          { form: 'e-ie alternation', tags: ['class'] },
          { form: 'ie', tags: ['romanization'] },
          { form: 'hablado', tags: ['participle', 'past'] },
          { form: 'habla', tags: ['alternative'] },
        ],
        senses: [{ glosses: ['to speak'] }],
      },
    ]);
    expect(lex.headwords.get('hablar')?.inflections).toEqual([
      'hablado',
      'habla',
    ]);
    expect(lex.lemmasOfForm.has('es-conj')).toBe(false);
    expect(lex.lemmasOfForm.has('irregular')).toBe(false);
    expect(lex.lemmasOfForm.has('-')).toBe(false);
    expect(lex.lemmasOfForm.has('ie')).toBe(false);
  });

  test('skips non-word headwords and alt-of/obsolete/archaic entries', async () => {
    const lex = await buildLexicon([
      {
        word: 'i/languages M to Z',
        pos: 'noun',
        lang_code: 'es',
        forms: [{ form: 'íes', tags: ['plural'] }],
        senses: [{ glosses: ['i'] }],
      },
      {
        word: 'Perro',
        pos: 'noun',
        lang_code: 'es',
        senses: [{ glosses: ['x'] }],
      },
      {
        word: 'her',
        pos: 'verb',
        lang_code: 'es',
        forms: [{ form: 'hers', tags: ['plural'] }],
        senses: [
          {
            glosses: ['alternative form of hacer'],
            tags: ['alt-of', 'alternative', 'obsolete', 'regional'],
          },
        ],
      },
      {
        word: 'antiguo',
        pos: 'adj',
        lang_code: 'es',
        senses: [{ glosses: ['a'], tags: ['archaic'] }],
      },
      {
        word: 'viejo',
        pos: 'adj',
        lang_code: 'es',
        senses: [{ glosses: ['a'], tags: ['obsolete'] }, { glosses: ['b'] }],
      },
    ]);
    expect([...lex.headwords.keys()]).toEqual(['viejo']);
    expect(lex.lemmasOfForm.has('hers')).toBe(false);
    expect(lex.lemmasOfForm.has('íes')).toBe(false);
  });

  test('ignores POS entries that only name a letter', async () => {
    const lex = await buildLexicon([
      {
        word: 'de',
        pos: 'noun',
        lang_code: 'es',
        head_templates: [{ args: { '1': 'f' } }],
        forms: [{ form: 'des', tags: ['plural'] }],
        senses: [{ glosses: ['The name of the Latin-script letter D/d.'] }],
      },
      {
        word: 'de',
        pos: 'prep',
        lang_code: 'es',
        senses: [{ glosses: ['of'] }],
      },
      {
        word: 'ge',
        pos: 'noun',
        lang_code: 'es',
        head_templates: [{ args: { '1': 'f' } }],
        senses: [{ glosses: ['The name of the Latin script letter G.'] }],
      },
    ]);
    expect(lex.headwords.get('de')).toMatchObject({
      pos: ['prep'],
      forms: {},
      inflections: [],
      glosses: { prep: ['of'] },
    });
    expect(lex.headwords.get('de')?.gender).toBeUndefined();
    expect(lex.headwords.has('ge')).toBe(false);
  });
});
