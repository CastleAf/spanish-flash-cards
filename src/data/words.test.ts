// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadWords } from './words';

function stubFetch(calls: string[], opts: { failChunk?: boolean } = {}) {
  return async (url: string | URL | Request): Promise<Response> => {
    const path = String(url);
    calls.push(path);
    if (opts.failChunk && path !== '/data/index.json') {
      return new Response('', { status: 404 });
    }
    const body = readFileSync(join('public', path), 'utf8');
    return new Response(body, { status: 200 });
  };
}

describe('loadWords', () => {
  it('loads every chunk once, sorted by frequency', async () => {
    const calls: string[] = [];
    const words = await loadWords(stubFetch(calls));
    expect(
      calls.filter((u) => u.endsWith('words-0001-1000.json')),
    ).toHaveLength(1);
    expect(words.length).toBeGreaterThanOrEqual(1000);
    expect(words.map((w) => w.freqRank)).toEqual(
      [...words.map((w) => w.freqRank)].sort((a, b) => a - b),
    );
    expect(new Set(words.map((w) => w.id)).size).toBe(words.length);
  });

  it('reports a failed chunk with its URL', async () => {
    await expect(loadWords(stubFetch([], { failChunk: true }))).rejects.toThrow(
      '/data/words-0001-1000.json',
    );
  });
});
