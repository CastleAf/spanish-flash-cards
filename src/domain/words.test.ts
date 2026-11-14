// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cardIdOf } from './ids';
import type { CardState } from './types';
import { makeCard, makeEvent, makeWord } from '../test/fixtures';
import {
  filterWords,
  isLeech,
  matchesQuery,
  NO_FILTER,
  recentAnswers,
  wordStatus,
  type CardMap,
} from './words';

const due = new Date('2026-01-01T00:00:00Z');
const cancion = makeWord('canción', 1, { article: 'la', en: ['song'] });
const perro = makeWord('perro', 2, {
  article: 'el',
  forms: { fem: 'perra' },
  en: ['dog'],
});
const coger = makeWord('coger', 3, {
  en: ['to take, to catch'],
  cefr: 'B1',
  topics: ['transport-travel'],
});

function mapOf(...cards: CardState[]): CardMap {
  return new Map(cards.map((c) => [c.id, c]));
}

describe('wordStatus / isLeech', () => {
  it('wordStatus follows the ES→EN card; EN→ES is ignored', () => {
    const known = makeCard({
      wordId: perro.id,
      state: 2,
      dueAt: due,
      scheduledDays: 30,
    });
    const enEsNew = makeCard({
      wordId: perro.id,
      direction: 'en-es',
      state: 0,
      dueAt: due,
    });
    expect(wordStatus(perro, mapOf(known, enEsNew))).toBe('known');
    expect(wordStatus(perro, mapOf(enEsNew))).toBe('new');
    expect(wordStatus(perro, mapOf())).toBe('new');
  });
  it('a suspended word is suspended', () => {
    const c = makeCard({
      wordId: perro.id,
      state: 2,
      dueAt: due,
      scheduledDays: 30,
      suspended: true,
    });
    expect(wordStatus(perro, mapOf(c))).toBe('suspended');
  });
  it('a word is a leech when either direction is', () => {
    const c = {
      ...makeCard({
        wordId: perro.id,
        direction: 'en-es',
        state: 1,
        dueAt: due,
      }),
      leech: true,
    };
    expect(isLeech(perro, mapOf(c))).toBe(true);
    expect(isLeech(perro, mapOf())).toBe(false);
  });
});

describe('matchesQuery', () => {
  it.each([
    ['cancion', true],
    ['  Canción ', true],
    ['CANCION', true],
    ['canc', true],
    ['ancion', false],
    ['song', true],
    ['   ', true],
  ])('matchesQuery(canción, %j) → %s', (q, ok) => {
    expect(matchesQuery(cancion, q)).toBe(ok);
  });
  it('matches article+lemma, the feminine form and later English words', () => {
    expect(matchesQuery(perro, 'el perro')).toBe(true);
    expect(matchesQuery(perro, 'perro')).toBe(true);
    expect(matchesQuery(perro, 'perra')).toBe(true);
    expect(matchesQuery(coger, 'catch')).toBe(true);
    expect(matchesQuery(coger, 'atch')).toBe(false);
  });
  it('a word starts after a slash, an opening bracket or a hyphen too', () => {
    const he = makeWord('es', 9, { id: 'ser-v', en: ['he/she is'] });
    const usted = makeWord('usted', 10, { en: ['you (formal)'] });
    const famous = makeWord('conocido', 11, { en: ['well-known'] });
    expect(matchesQuery(he, 'she')).toBe(true);
    expect(matchesQuery(he, 'he/she')).toBe(true);
    expect(matchesQuery(usted, 'formal')).toBe(true);
    expect(matchesQuery(usted, 'you (f')).toBe(true);
    expect(matchesQuery(famous, 'known')).toBe(true);
    expect(matchesQuery(famous, 'nown')).toBe(false);
    expect(matchesQuery(cancion, 'ancion')).toBe(false);
  });
});

describe('filterWords', () => {
  const words = [coger, perro, cancion];
  const leechCard = {
    ...makeCard({ wordId: perro.id, direction: 'en-es', state: 1, dueAt: due }),
    leech: true,
  };
  const knownCancion = makeCard({
    wordId: cancion.id,
    state: 2,
    dueAt: due,
    scheduledDays: 30,
  });
  const cards = mapOf(leechCard, knownCancion);

  it('combines query, status, level and topic, in freqRank order', () => {
    expect(
      filterWords(words, cards, { ...NO_FILTER, status: 'known' }).map(
        (w) => w.lemma,
      ),
    ).toEqual(['canción']);
    expect(
      filterWords(words, cards, { ...NO_FILTER, level: 'B1' }).map(
        (w) => w.lemma,
      ),
    ).toEqual(['coger']);
    expect(
      filterWords(words, cards, {
        ...NO_FILTER,
        topic: 'transport-travel',
      }).map((w) => w.lemma),
    ).toEqual(['coger']);
    expect(
      filterWords(words, cards, { ...NO_FILTER, query: 'pe' }).map(
        (w) => w.lemma,
      ),
    ).toEqual(['perro']);
    expect(
      filterWords(words, cards, {
        query: 'c',
        status: 'new',
        level: 'B1',
        topic: 'transport-travel',
      }).map((w) => w.lemma),
    ).toEqual(['coger']);
    expect(
      filterWords(words, cards, { ...NO_FILTER, status: 'known', level: 'B1' }),
    ).toEqual([]);
  });
  it('status "leech" filters leeches; NO_FILTER returns every word', () => {
    expect(
      filterWords(words, cards, { ...NO_FILTER, status: 'leech' }).map(
        (w) => w.lemma,
      ),
    ).toEqual(['perro']);
    expect(filterWords(words, cards, NO_FILTER).map((w) => w.lemma)).toEqual([
      'canción',
      'perro',
      'coger',
    ]);
  });
});

describe('recentAnswers', () => {
  const es = cardIdOf('perro-n', 'es-en');
  const en = cardIdOf('perro-n', 'en-es');
  it('labels, collapses word-level actions, skips undone events, and limits', () => {
    const undone = makeEvent(es, 'review', '2026-01-05T10:00:00Z', {
      rating: 'easy',
    });
    const events = [
      makeEvent(es, 'review', '2026-01-01T10:00:00Z', { rating: 'good' }),
      makeEvent(en, 'review', '2026-01-02T10:00:00Z', { rating: 'again' }),
      makeEvent(es, 'mark-known', '2026-01-03T10:00:00Z'),
      makeEvent(en, 'mark-known', '2026-01-03T10:00:00Z'),
      undone,
      makeEvent(es, 'undo', '2026-01-06T10:00:00Z', { undoes: undone.id }),
    ];
    const out = recentAnswers(events);
    expect(out).toEqual([
      { at: '2026-01-03T10:00:00Z', label: 'Marked known', direction: 'both' },
      { at: '2026-01-02T10:00:00Z', label: 'Forgot', direction: 'en-es' },
      { at: '2026-01-01T10:00:00Z', label: 'Knew it', direction: 'es-en' },
    ]);
    expect(recentAnswers(events, 2)).toHaveLength(2);
  });
  it('labels easy, reset, suspend and unsuspend', () => {
    const out = recentAnswers([
      makeEvent(es, 'review', '2026-01-01T00:00:00Z', { rating: 'easy' }),
      makeEvent(es, 'reset', '2026-01-02T00:00:00Z'),
      makeEvent(es, 'suspend', '2026-01-03T00:00:00Z'),
      makeEvent(es, 'unsuspend', '2026-01-04T00:00:00Z'),
    ]);
    expect(out.map((e) => e.label)).toEqual([
      'Unsuspended',
      'Suspended',
      'Reset',
      'Easy',
    ]);
  });
});
