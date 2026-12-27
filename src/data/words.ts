import type { Word } from '../domain/types';

interface IndexEntry {
  chunk: string;
}

export async function getJson<T>(
  fetchFn: typeof fetch,
  url: string,
): Promise<T> {
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return (await res.json()) as T;
}

export async function loadWords(
  fetchFn: typeof fetch = (url) => fetch(url),
): Promise<Word[]> {
  const index = await getJson<IndexEntry[]>(fetchFn, '/data/index.json');
  const chunks = [...new Set(index.map((e) => e.chunk))];
  const loaded = await Promise.all(
    chunks.map((chunk) => getJson<Word[]>(fetchFn, `/data/${chunk}`)),
  );
  return loaded.flat().sort((a, b) => a.freqRank - b.freqRank);
}
