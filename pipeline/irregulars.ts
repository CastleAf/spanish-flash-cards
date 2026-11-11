import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseFrequencyList } from './lib/frequency.ts';
import { buildLexicon, readKaikki } from './lib/kaikki.ts';
import { irregularCandidates } from './lib/irregulars.ts';
import type { RankedLemma } from './lib/rank.ts';

const TOP_LEMMAS = 1000;
const MAX_SURFACE_RANK = 2000;

const freq = parseFrequencyList(readFileSync('data/raw/es_50k.txt', 'utf8'));
const lexicon = await buildLexicon(readKaikki('data/raw/kaikki-es.jsonl'));
const ranked = JSON.parse(
  readFileSync('data/interim/ranked.json', 'utf8'),
) as RankedLemma[];
const rankedTop = new Set(ranked.slice(0, TOP_LEMMAS).map((r) => r.lemma));
const candidates = irregularCandidates(
  freq,
  lexicon,
  rankedTop,
  MAX_SURFACE_RANK,
);

mkdirSync('data/interim', { recursive: true });
writeFileSync(
  'data/interim/irregular-candidates.json',
  JSON.stringify(candidates, null, 2) + '\n',
);
console.log(`wrote ${candidates.length} irregular-form candidates`);
