import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseFrequencyList } from './lib/frequency.ts';
import { buildLexicon, readKaikki, type POS } from './lib/kaikki.ts';
import { creditCounts, rankLemmas, uncreditedForms } from './lib/rank.ts';

const LIMIT = 6500;
const GUARD_TOP = 2500;
const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;

const forced = read<{ lemma: string; pos: POS; reason: string }[]>(
  'data/curated/force-headwords.json',
);
const ignored = read<{ form: string; reason: string }[]>(
  'data/curated/ignored-forms.json',
).map((i) => i.form);
const freq = parseFrequencyList(readFileSync('data/raw/es_50k.txt', 'utf8'));
const lexicon = await buildLexicon(
  readKaikki('data/raw/kaikki-es.jsonl'),
  forced,
);

const missing = forced.filter(
  (f) => lexicon.headwords.get(f.lemma)?.pos[0] !== f.pos,
);
if (missing.length > 0) {
  console.error(
    `force-headwords not found in Wiktionary with that POS: ${missing.map((f) => `${f.lemma} (${f.pos})`).join(', ')}`,
  );
  process.exit(1);
}
const uncredited = uncreditedForms(freq, lexicon, GUARD_TOP, ignored);
if (uncredited.length > 0) {
  console.error(
    `${uncredited.length} of the top ${GUARD_TOP} forms credit no headword; add each to data/curated/force-headwords.json or data/curated/ignored-forms.json:\n${uncredited.join(', ')}`,
  );
  process.exit(1);
}

const ranked = rankLemmas(creditCounts(freq, lexicon), lexicon, LIMIT);
mkdirSync('data/interim', { recursive: true });
writeFileSync(
  'data/interim/ranked.json',
  JSON.stringify(ranked, null, 2) + '\n',
);
console.log(
  `${lexicon.headwords.size} headwords; wrote ${ranked.length} ranked lemmas`,
);
