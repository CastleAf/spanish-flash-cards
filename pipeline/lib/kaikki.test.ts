import { describe, expect, test } from 'vitest';
import { FIXTURE } from './kaikki.fixture.ts';
import { buildLexicon } from './kaikki.ts';

describe('buildLexicon', () => {
  test('builds headwords with POS, gender and forms', async () => {
    const lex = await buildLexicon(FIXTURE);
    expect(lex.headwords.get('perro')).toMatchObject({
      pos: ['noun', 'adj'],
      gender: 'm',
      formsByPos: { noun: { plural: 'perros', fem: 'perra' } },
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

  test('plural and feminine forms are kept per POS, from the first entry of that POS', async () => {
    const lex = await buildLexicon([
      {
        word: 'mano',
        pos: 'noun',
        lang_code: 'es',
        head_templates: [{ args: { '1': 'f' } }],
        forms: [{ form: 'manos', tags: ['plural'] }],
        senses: [{ glosses: ['hand'] }],
      },
      {
        word: 'mano',
        pos: 'adj',
        lang_code: 'es',
        forms: [
          { form: 'mana', tags: ['feminine'] },
          { form: 'manos', tags: ['plural'] },
        ],
        senses: [{ glosses: ['x'] }],
      },
      {
        word: 'mano',
        pos: 'noun',
        lang_code: 'es',
        head_templates: [{ args: { '1': 'm' } }],
        forms: [
          { form: 'manos', tags: ['plural'] },
          { form: 'mana', tags: ['feminine'] },
        ],
        senses: [{ glosses: ['buddy (second etymology)'] }],
      },
      {
        word: 'ser',
        pos: 'verb',
        lang_code: 'es',
        senses: [{ glosses: ['to be'] }],
      },
      {
        word: 'ser',
        pos: 'noun',
        lang_code: 'es',
        head_templates: [{ args: { '1': 'm' } }],
        forms: [{ form: 'seres', tags: ['plural'] }],
        senses: [{ glosses: ['being'] }],
      },
    ]);
    expect(lex.headwords.get('mano')?.formsByPos).toEqual({
      noun: { plural: 'manos' },
      adj: { fem: 'mana', plural: 'manos' },
    });
    expect(lex.headwords.get('ser')?.formsByPos).toEqual({
      noun: { plural: 'seres' },
    });
  });

  test('an adjective plural is its masculine (or common) plural', async () => {
    const lex = await buildLexicon([
      {
        word: 'rojo',
        pos: 'adj',
        lang_code: 'es',
        forms: [
          { form: 'roja', tags: ['feminine'] },
          { form: 'rojos', tags: ['masculine', 'plural'] },
          { form: 'rojas', tags: ['feminine', 'plural'] },
        ],
        senses: [{ glosses: ['red'] }],
      },
      {
        word: 'joven',
        pos: 'adj',
        lang_code: 'es',
        forms: [
          { form: 'jóvenes', tags: ['feminine', 'masculine', 'plural'] },
          { form: 'jovencísimo', tags: ['superlative'] },
        ],
        senses: [{ glosses: ['young'] }],
      },
    ]);
    expect(lex.headwords.get('rojo')?.formsByPos).toEqual({
      adj: { plural: 'rojos', fem: 'roja' },
    });
    expect(lex.headwords.get('joven')?.formsByPos).toEqual({
      adj: { plural: 'jóvenes' },
    });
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

  test('skips non-word headwords and obsolete/archaic entries', async () => {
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

  test('alt-of entries credit their targets like form-of entries', async () => {
    const lex = await buildLexicon([
      {
        word: 'buen',
        pos: 'adj',
        lang_code: 'es',
        forms: [{ form: 'bueno', tags: ['standard'] }],
        senses: [
          {
            glosses: ['apocopic form of bueno'],
            tags: ['abbreviation', 'alt-of', 'apocopic', 'masculine'],
            alt_of: [{ word: 'bueno' }],
          },
        ],
      },
      {
        word: 'quizás',
        pos: 'adv',
        lang_code: 'es',
        senses: [
          {
            glosses: ['alternative form of quizá'],
            tags: ['alt-of', 'alternative'],
            alt_of: [{ word: 'quizá' }],
          },
        ],
      },
      {
        word: 'her',
        pos: 'verb',
        lang_code: 'es',
        senses: [
          {
            glosses: ['alternative form of hacer'],
            tags: ['alt-of', 'alternative', 'obsolete'],
            alt_of: [{ word: 'hacer' }],
          },
        ],
      },
    ]);
    expect(lex.headwords.size).toBe(0);
    expect(lex.lemmasOfForm.get('buen')).toEqual(['bueno']);
    expect(lex.lemmasOfForm.get('quizás')).toEqual(['quizá']);
    expect(lex.lemmasOfForm.has('bueno')).toBe(false);
    expect(lex.lemmasOfForm.has('her')).toBe(false);
  });

  test('Internet-slang alt-of senses credit nothing', async () => {
    const lex = await buildLexicon([
      {
        word: 'hay',
        pos: 'verb',
        lang_code: 'es',
        senses: [
          {
            glosses: ['form of haber'],
            tags: ['form-of'],
            form_of: [{ word: 'haber' }],
          },
        ],
      },
      {
        word: 'hay',
        pos: 'adv',
        lang_code: 'es',
        senses: [
          {
            glosses: ['alternative form of ahí'],
            tags: ['Internet', 'alt-of', 'alternative', 'colloquial'],
            alt_of: [{ word: 'ahí' }],
          },
        ],
      },
    ]);
    expect(lex.lemmasOfForm.get('hay')).toEqual(['haber']);
  });

  test('a forced headword is kept with its POS first, even when alt-of, form-of or archaic', async () => {
    const lex = await buildLexicon(
      [
        {
          word: 'muy',
          pos: 'adv',
          lang_code: 'es',
          senses: [
            {
              glosses: ['apocopic form of mucho; very'],
              tags: ['alt-of', 'apocopic'],
              alt_of: [{ word: 'mucho' }],
            },
          ],
        },
        {
          word: 'os',
          pos: 'intj',
          lang_code: 'es',
          senses: [
            {
              glosses: ['alternative form of ox'],
              tags: ['alt-of', 'alternative'],
              alt_of: [{ word: 'ox' }],
            },
          ],
        },
        {
          word: 'os',
          pos: 'pron',
          lang_code: 'es',
          senses: [
            {
              glosses: ['dative and accusative of vosotros'],
              tags: ['form-of'],
              form_of: [{ word: 'vosotros' }],
            },
          ],
        },
        {
          word: 'vosotros',
          pos: 'pron',
          lang_code: 'es',
          forms: [{ form: 'vosotras', tags: ['feminine'] }],
          senses: [{ glosses: ['you'], tags: ['archaic', 'informal'] }],
        },
        {
          word: 'fin',
          pos: 'adj',
          lang_code: 'es',
          senses: [{ glosses: ['fine'] }],
        },
        {
          word: 'fin',
          pos: 'noun',
          lang_code: 'es',
          forms: [{ form: 'fines', tags: ['plural'] }],
          senses: [{ glosses: ['end'], tags: ['archaic'] }],
        },
      ],
      [
        { lemma: 'muy', pos: 'adv' },
        { lemma: 'os', pos: 'pron' },
        { lemma: 'vosotros', pos: 'pron' },
        { lemma: 'fin', pos: 'noun' },
      ],
    );
    expect(lex.headwords.get('muy')).toMatchObject({
      pos: ['adv'],
      glosses: { adv: ['apocopic form of mucho; very'] },
    });
    expect(lex.headwords.get('os')?.pos).toEqual(['pron']);
    expect(lex.lemmasOfForm.get('os')).toEqual(['ox']);
    expect(lex.headwords.get('vosotros')).toMatchObject({
      pos: ['pron'],
      inflections: ['vosotras'],
    });
    expect(lex.headwords.get('fin')).toMatchObject({
      pos: ['noun', 'adj'],
      inflections: ['fines'],
    });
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
      formsByPos: {},
      inflections: [],
      glosses: { prep: ['of'] },
    });
    expect(lex.headwords.get('de')?.gender).toBeUndefined();
    expect(lex.headwords.has('ge')).toBe(false);
  });
});
