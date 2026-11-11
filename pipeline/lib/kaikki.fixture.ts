import type { KaikkiEntry } from './kaikki.ts';

const verb = (word: string): KaikkiEntry => ({
  word,
  pos: 'verb',
  lang_code: 'es',
  senses: [{ glosses: [`to ${word}`] }],
});

export const FIXTURE: KaikkiEntry[] = [
  {
    word: 'perro',
    pos: 'noun',
    lang_code: 'es',
    head_templates: [{ args: { '1': 'm' } }],
    forms: [
      { form: 'perros', tags: ['plural'] },
      { form: 'perra', tags: ['feminine'] },
      { form: 'perras', tags: ['feminine', 'plural'] },
    ],
    senses: [{ glosses: ['dog'], tags: ['masculine'] }],
  },
  {
    word: 'perro',
    pos: 'adj',
    lang_code: 'es',
    senses: [{ glosses: ['x'.repeat(200)] }],
  },
  {
    word: 'agua',
    pos: 'noun',
    lang_code: 'es',
    head_templates: [{ args: { '1': 'f' } }],
    senses: [{ glosses: ['water'], tags: ['feminine'] }],
  },
  {
    word: 'agua',
    pos: 'verb',
    lang_code: 'es',
    senses: [
      {
        glosses: ['form of aguar'],
        tags: ['form-of'],
        form_of: [{ word: 'aguar' }],
      },
    ],
  },
  {
    word: 'fue',
    pos: 'verb',
    lang_code: 'es',
    senses: [
      { glosses: ['of ir'], tags: ['form-of'], form_of: [{ word: 'ir' }] },
      { glosses: ['of ser'], tags: ['form-of'], form_of: [{ word: 'ser' }] },
    ],
  },
  verb('ir'),
  verb('ser'),
  verb('comer'),
  { word: 'como', pos: 'adv', lang_code: 'es', senses: [{ glosses: ['how'] }] },
  {
    word: 'como',
    pos: 'verb',
    lang_code: 'es',
    senses: [
      {
        glosses: ['of comer'],
        tags: ['form-of'],
        form_of: [{ word: 'comer' }],
      },
    ],
  },
  {
    word: 'estudiante',
    pos: 'noun',
    lang_code: 'es',
    head_templates: [{ args: { '1': 'mf' } }],
    senses: [{ glosses: ['student'] }],
  },
  {
    word: 'Madrid',
    pos: 'name',
    lang_code: 'es',
    senses: [{ glosses: ['city'] }],
  },
  { word: 'dog', pos: 'noun', lang_code: 'en', senses: [{ glosses: ['x'] }] },
];
