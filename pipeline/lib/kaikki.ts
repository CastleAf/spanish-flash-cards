import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

export type POS =
  | 'noun'
  | 'verb'
  | 'adj'
  | 'adv'
  | 'pron'
  | 'prep'
  | 'conj'
  | 'det'
  | 'interj'
  | 'num'
  | 'phrase';

export interface KaikkiEntry {
  word: string;
  pos: string;
  lang_code?: string;
  head_templates?: { args?: Record<string, string> }[];
  forms?: { form: string; tags?: string[] }[];
  senses?: {
    glosses?: string[];
    tags?: string[];
    form_of?: { word: string }[];
  }[];
}

export interface Headword {
  lemma: string;
  pos: POS[];
  gender?: 'm' | 'f' | 'mf';
  forms: { plural?: string; fem?: string };
  inflections: string[];
  glosses: Partial<Record<POS, string[]>>;
}

export interface Lexicon {
  headwords: Map<string, Headword>;
  lemmasOfForm: Map<string, string[]>;
}

const POS_MAP: Record<string, POS> = {
  noun: 'noun',
  verb: 'verb',
  adj: 'adj',
  adv: 'adv',
  pron: 'pron',
  prep: 'prep',
  conj: 'conj',
  det: 'det',
  article: 'det',
  intj: 'interj',
  num: 'num',
  phrase: 'phrase',
};

const GENDER: Record<string, 'm' | 'f' | 'mf'> = {
  m: 'm',
  f: 'f',
  mf: 'mf',
  mfbysense: 'mf',
};

const LEMMA = /^[a-záéíóúüñ]+$/;
const FORM = /^[a-záéíóúüñ]+( [a-záéíóúüñ]+)*$/;
const BAD_FORM_TAGS = [
  'table-tags',
  'inflection-template',
  'class',
  'romanization',
];
const DEAD_SENSE_TAGS = ['alt-of', 'obsolete', 'archaic'];
const LETTER_NAME = /name of the (Latin[- ]script )?letter/i;

const MAX_GLOSSES = 4;
const MAX_GLOSS_LENGTH = 120;

export async function* readKaikki(path: string): AsyncIterable<KaikkiEntry> {
  const lines = createInterface({
    input: createReadStream(path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (line.trim()) yield JSON.parse(line) as KaikkiEntry;
  }
}

function addLemma(map: Map<string, string[]>, form: string, lemma: string) {
  const lemmas = map.get(form);
  if (!lemmas) map.set(form, [lemma]);
  else if (!lemmas.includes(lemma)) lemmas.push(lemma);
}

function exactlyTagged(
  forms: NonNullable<KaikkiEntry['forms']>,
  tag: string,
): string | undefined {
  return forms.find((f) => f.tags?.length === 1 && f.tags[0] === tag)?.form;
}

export async function buildLexicon(
  entries: Iterable<KaikkiEntry> | AsyncIterable<KaikkiEntry>,
): Promise<Lexicon> {
  const headwords = new Map<string, Headword>();
  const lemmasOfForm = new Map<string, string[]>();

  for await (const entry of entries) {
    if (entry.lang_code && entry.lang_code !== 'es') continue;
    const pos = POS_MAP[entry.pos];
    if (!pos) continue;
    const senses = entry.senses ?? [];
    if (
      senses.length > 0 &&
      senses.every((s) => s.tags?.some((t) => DEAD_SENSE_TAGS.includes(t)))
    )
      continue;

    if (senses.length > 0 && senses.every((s) => s.tags?.includes('form-of'))) {
      for (const sense of senses)
        for (const f of sense.form_of ?? [])
          addLemma(lemmasOfForm, entry.word, f.word);
      continue;
    }

    if (!LEMMA.test(entry.word)) continue;
    const glossList = senses.flatMap((s) => s.glosses ?? []);
    if (glossList.length > 0 && glossList.every((g) => LETTER_NAME.test(g)))
      continue;

    let headword = headwords.get(entry.word);
    if (!headword) {
      headword = {
        lemma: entry.word,
        pos: [],
        forms: {},
        inflections: [],
        glosses: {},
      };
      headwords.set(entry.word, headword);
    }
    if (!headword.pos.includes(pos)) headword.pos.push(pos);

    const forms = (entry.forms ?? [])
      .map((f) => ({ ...f, form: f.form.toLocaleLowerCase('es') }))
      .filter(
        (f) =>
          FORM.test(f.form) && !f.tags?.some((t) => BAD_FORM_TAGS.includes(t)),
      );
    for (const { form } of forms) {
      if (!headword.inflections.includes(form)) headword.inflections.push(form);
      addLemma(lemmasOfForm, form, entry.word);
    }
    const plural = exactlyTagged(forms, 'plural');
    const fem = exactlyTagged(forms, 'feminine');
    if (plural && !headword.forms.plural) headword.forms.plural = plural;
    if (fem && !headword.forms.fem) headword.forms.fem = fem;

    if (pos === 'noun' && !headword.gender) {
      const gender = GENDER[entry.head_templates?.[0]?.args?.['1'] ?? ''];
      if (gender) headword.gender = gender;
    }

    const glosses = (headword.glosses[pos] ??= []);
    for (const sense of senses) {
      for (const gloss of sense.glosses ?? []) {
        if (glosses.length >= MAX_GLOSSES) break;
        glosses.push(gloss.slice(0, MAX_GLOSS_LENGTH));
      }
    }
  }
  return { headwords, lemmasOfForm };
}
