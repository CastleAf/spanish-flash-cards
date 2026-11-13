export const AUDIO_CACHE = 'audio';
export const SLOW_RATE = 0.75;
const PREFETCH_CONCURRENCY = 3;

export interface AudioPlayer {
  ensureCached(url: string): Promise<boolean>;
  play(url: string, opts?: { slow?: boolean }): Promise<void>;
  prefetch(urls: readonly string[]): void;
  isCached(url: string): boolean;
  /** How many of `urls` are known to be in the cache (in-memory set). */
  cachedCount(urls: readonly string[]): number;
  /** Call inside a tap: lets later, effect-driven play() calls through on iOS. Silent. */
  unlock(): void;
}

export function clipUrl(file: string): string {
  return `/audio/${file}`;
}

const pathOf = (url: string) => new URL(url, location.origin).pathname;

export function createAudioPlayer(
  deps: {
    audio?: HTMLAudioElement;
    fetchFn?: (url: string) => Promise<Response>;
    cachesApi?: CacheStorage;
  } = {},
): AudioPlayer {
  const audio =
    deps.audio ??
    (() => {
      const a = new Audio();
      a.crossOrigin = 'anonymous';
      return a;
    })();
  const fetchFn = deps.fetchFn ?? ((url: string) => fetch(url));
  const cachesApi =
    'cachesApi' in deps
      ? deps.cachesApi
      : typeof caches === 'undefined'
        ? undefined
        : caches;

  // Pathnames of clips known to be in the cache, so play() can decide synchronously.
  const cached = new Set<string>();

  // Fire and forget: until it resolves, clips are treated as uncached and re-verified.
  void (async () => {
    try {
      const cache = await cachesApi?.open(AUDIO_CACHE);
      for (const req of (await cache?.keys()) ?? [])
        cached.add(new URL(req.url).pathname);
    } catch {
      // ignore: playback still works through ensureCached
    }
  })();

  async function ensureCached(url: string): Promise<boolean> {
    const path = pathOf(url);
    if (cached.has(path)) return true;
    // Without the Cache API nothing can be stored; play() falls back to the network.
    if (!cachesApi) return false;
    try {
      const res = await fetchFn(url);
      // Cloudflare's SPA fallback answers a missing clip with 200 text/html: only store audio/mpeg.
      if (!(
        res.ok &&
        res.status === 200 &&
        res.headers.get('content-type')?.startsWith('audio/mpeg')
      )) {
        return false;
      }
      const cache = await cachesApi.open(AUDIO_CACHE);
      await cache.put(url, res);
      cached.add(path);
      return true;
    } catch {
      return false;
    }
  }

  function start(url: string, slow: boolean | undefined): Promise<void> {
    audio.src = url;
    audio.playbackRate = slow ? SLOW_RATE : 1;
    return audio.play();
  }

  function play(url: string, opts?: { slow?: boolean }): Promise<void> {
    // iOS only allows play() inside the user gesture: no await before it when cached.
    if (cached.has(pathOf(url))) return start(url, opts?.slow);
    return (async () => {
      if (!cachesApi) return start(url, opts?.slow);
      if (!(await ensureCached(url))) throw new Error('Audio unavailable');
      return start(url, opts?.slow);
    })();
  }

  function prefetch(urls: readonly string[]): void {
    const queue = [...new Set(urls)].filter((u) => !cached.has(pathOf(u)));
    const worker = async () => {
      for (let u = queue.shift(); u !== undefined; u = queue.shift())
        await ensureCached(u);
    };
    for (let i = 0; i < PREFETCH_CONCURRENCY; i++) void worker();
  }

  const isCached = (url: string) => cached.has(pathOf(url));
  const cachedCount = (urls: readonly string[]) =>
    new Set(urls.filter(isCached)).size;

  function unlock(): void {
    // No source, so nothing is heard. Called inside a tap, play() still lifts
    // WebKit's user-gesture restriction on the element. Its promise rejects, or
    // stays pending until the next clip plays, so it is only caught (never paused).
    if (audio.src) {
      audio.removeAttribute('src');
      audio.load();
    }
    audio.play().catch(() => {});
  }

  return { ensureCached, play, prefetch, isCached, cachedCount, unlock };
}
