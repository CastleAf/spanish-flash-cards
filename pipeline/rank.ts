import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseFrequencyList } from './lib/frequency.ts';
import { buildLexicon, readKaikki } from './lib/kaikki.ts';
import { creditCounts, rankLemmas } from './lib/rank.ts';

const LIMIT = 1500;

const freq = parseFrequencyList(readFileSync('data/raw/es_50k.txt', 'utf8'));
const lexicon = await buildLexicon(readKaikki('data/raw/kaikki-es.jsonl'));
const ranked = rankLemmas(creditCounts(freq, lexicon), lexicon, LIMIT);

mkdirSync('data/interim', { recursive: true });
writeFileSync(
  'data/interim/ranked.json',
  JSON.stringify(ranked, null, 2) + '\n',
);
console.log(
  `${lexicon.headwords.size} headwords; wrote ${ranked.length} ranked lemmas`,
);
