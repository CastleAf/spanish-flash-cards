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
    alt_of?: { word: string }[];
  }[];
}

export type Forms = { plural?: string; fem?: string };

export interface Headword {
  lemma: string;
  pos: POS[];
  gender?: 'm' | 'f' | 'mf';
  /** Plural/feminine per POS, from that POS's first entry, so a noun never takes another entry's forms. */
  formsByPos: Partial<Record<POS, Forms>>;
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
const DEAD_SENSE_TAGS = ['obsolete', 'archaic'];
const POINTER_SENSE_TAGS = ['form-of', 'alt-of'];
// Internet-slang spellings (hay for ahí, t for te) would split a real form's count.
const NO_CREDIT_SENSE_TAGS = [...DEAD_SENSE_TAGS, 'Internet'];
const LETTER_NAME = /name of the (Latin[- ]script )?letter/i;

const MAX_GLOSSES = 4;
const MAX_GLOSS_LENGTH = 120;

/** `keep` sees the raw line, so unwanted entries skip the slow JSON parsing. */
export async function* readKaikki(
  path: string,
  keep: (line: string) => boolean = () => true,
): AsyncIterable<KaikkiEntry> {
  const lines = createInterface({
    input: createReadStream(path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (line.trim() && keep(line)) yield JSON.parse(line) as KaikkiEntry;
  }
}

function addLemma(map: Map<string, string[]>, form: string, lemma: string) {
  const lemmas = map.get(form);
  if (!lemmas) map.set(form, [lemma]);
  else if (!lemmas.includes(lemma)) lemmas.push(lemma);
}

function exactlyTagged(
  forms: NonNullable<KaikkiEntry['forms']>,
  ...tags: string[]
): string | undefined {
  return forms.find(
    (f) =>
      f.tags?.length === tags.length && tags.every((t) => f.tags!.includes(t)),
  )?.form;
}

/**
 * An entry whose senses are all form-of, alt-of, obsolete or archaic is not a headword:
 * its form-of/alt-of senses credit their targets, except obsolete, archaic and Internet-slang ones.
 * A forced headword ({ lemma, pos }) skips that rule for its POS, which goes first in `pos`.
 */
export async function buildLexicon(
  entries: Iterable<KaikkiEntry> | AsyncIterable<KaikkiEntry>,
  forced: { lemma: string; pos: POS }[] = [],
): Promise<Lexicon> {
  const headwords = new Map<string, Headword>();
  const lemmasOfForm = new Map<string, string[]>();
  const forcedPos = new Map(forced.map((f) => [f.lemma, f.pos]));

  for await (const entry of entries) {
    if (entry.lang_code && entry.lang_code !== 'es') continue;
    const pos = POS_MAP[entry.pos];
    if (!pos) continue;
    const senses = entry.senses ?? [];
    const isDead = (s: (typeof senses)[number]) =>
      s.tags?.some((t) => DEAD_SENSE_TAGS.includes(t)) ?? false;
    if (
      forcedPos.get(entry.word) !== pos &&
      senses.length > 0 &&
      senses.every(
        (s) => isDead(s) || s.tags?.some((t) => POINTER_SENSE_TAGS.includes(t)),
      )
    ) {
      const credited = senses.filter(
        (s) => !s.tags?.some((t) => NO_CREDIT_SENSE_TAGS.includes(t)),
      );
      for (const sense of credited)
        for (const f of [...(sense.form_of ?? []), ...(sense.alt_of ?? [])])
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
        formsByPos: {},
        inflections: [],
        glosses: {},
      };
      headwords.set(entry.word, headword);
    }
    const firstOfPos = !headword.pos.includes(pos);
    if (firstOfPos) headword.pos.push(pos);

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
    // Adjectives tag their plural masculine (rojos) or common to both genders (jóvenes).
    const plural =
      exactlyTagged(forms, 'plural') ??
      exactlyTagged(forms, 'masculine', 'plural') ??
      exactlyTagged(forms, 'feminine', 'masculine', 'plural');
    const fem = exactlyTagged(forms, 'feminine');
    // Only the first entry of a POS (the one that also sets a noun's gender) gives its forms:
    // a second etymology (mano 'bro', m) must not add fem 'mana' to mano 'hand' (f).
    if (firstOfPos && (plural || fem))
      headword.formsByPos[pos] = {
        ...(plural && { plural }),
        ...(fem && { fem }),
      };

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
  for (const [lemma, pos] of forcedPos) {
    const headword = headwords.get(lemma);
    if (headword?.pos.includes(pos))
      headword.pos = [pos, ...headword.pos.filter((p) => p !== pos)];
  }
  return { headwords, lemmasOfForm };
}
