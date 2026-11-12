import type { Topic } from '../../../pipeline/taxonomy.ts';
import type { Word } from '../../domain/types';

const POS_LABELS: Record<Word['pos'], string> = {
  noun: 'noun',
  verb: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  pron: 'pronoun',
  prep: 'preposition',
  conj: 'conjunction',
  det: 'determiner',
  interj: 'interjection',
  num: 'number',
  phrase: 'phrase',
};

const GENDER_LABELS = {
  m: 'masculine',
  f: 'feminine',
  mf: 'masculine or feminine',
} as const;

export function posLabel(word: Pick<Word, 'pos' | 'gender'>): string {
  const pos = POS_LABELS[word.pos];
  return word.pos === 'noun' && word.gender
    ? `${pos}, ${GENDER_LABELS[word.gender]}`
    : pos;
}

export const TOPIC_LABELS: Record<Topic, string> = {
  'greetings-basics': 'Greetings & basics',
  'people-family': 'People & family',
  'body-health': 'Body & health',
  'food-drink': 'Food & drink',
  home: 'Home',
  clothes: 'Clothes',
  'city-places': 'City & places',
  'transport-travel': 'Transport & travel',
  'nature-weather': 'Nature & weather',
  animals: 'Animals',
  'time-dates': 'Time & dates',
  numbers: 'Numbers',
  'colours-shapes': 'Colours & shapes',
  'work-jobs': 'Work & jobs',
  'school-education': 'School & education',
  'shopping-money': 'Shopping & money',
  'sports-leisure': 'Sports & leisure',
  technology: 'Technology',
  'emotions-character': 'Emotions & character',
  communication: 'Communication',
  'society-politics': 'Society & politics',
  'arts-culture': 'Arts & culture',
  'quantities-measures': 'Quantities & measures',
  'daily-routine': 'Daily routine',
  'thinking-knowing': 'Thinking & knowing',
  'movement-position': 'Movement & position',
  'describing-things': 'Describing things',
  'function-words': 'Function words',
};
