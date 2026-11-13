import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_CACHE, SLOW_RATE, clipUrl, createAudioPlayer } from './player';

function fakeCaches(store: Map<string, Response>): CacheStorage {
  const toPath = (r: RequestInfo | URL) =>
    new URL(
      typeof r === 'string' ? r : r instanceof URL ? r.href : r.url,
      location.origin,
    ).pathname;
  const cache = {
    put: async (r: RequestInfo | URL, res: Response) =>
      void store.set(toPath(r), res),
    match: async (r: RequestInfo | URL) => store.get(toPath(r)),
    keys: async () =>
      [...store.keys()].map((p) => new Request(new URL(p, location.origin))),
  };
  return {
    open: async (name: string) => {
      expect(name).toBe(AUDIO_CACHE);
      return cache as unknown as Cache;
    },
  } as unknown as CacheStorage;
}

const mpeg = () =>
  new Response('x', { status: 200, headers: { 'content-type': 'audio/mpeg' } });
const html = () =>
  new Response('<html>', {
    status: 200,
    headers: { 'content-type': 'text/html' },
  });
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('audio player', () => {
  let store: Map<string, Response>;
  let audio: {
    src: string;
    playbackRate: number;
    crossOrigin?: string;
    play: ReturnType<typeof vi.fn>;
  };
  let fetchFn: ReturnType<typeof vi.fn>;
  const make = () =>
    createAudioPlayer({
      audio: audio as unknown as HTMLAudioElement,
      fetchFn: fetchFn as unknown as (url: string) => Promise<Response>,
      cachesApi: fakeCaches(store),
    });

  beforeEach(() => {
    store = new Map();
    audio = { src: '', playbackRate: 1, play: vi.fn(() => Promise.resolve()) };
    fetchFn = vi.fn(async (url: string) => {
      if (url === '/audio/a.mp3') return html();
      if (url === '/audio/b.mp3') return new Response('nf', { status: 404 });
      if (url === '/audio/missing.mp3')
        return new Response('nf', { status: 404 });
      return mpeg();
    });
  });

  it('does not store a text/html 200 (SPA fallback) or a 404', async () => {
    const p = make();
    expect(await p.ensureCached('/audio/a.mp3')).toBe(false);
    expect(await p.ensureCached('/audio/b.mp3')).toBe(false);
    expect(store.size).toBe(0);
  });

  it('returns false when fetch throws', async () => {
    fetchFn.mockRejectedValueOnce(new Error('offline'));
    expect(await make().ensureCached('/audio/c.mp3')).toBe(false);
  });

  it('stores an audio/mpeg 200 and then plays synchronously', async () => {
    const p = make();
    expect(await p.ensureCached('/audio/c.mp3')).toBe(true);
    expect(store.has('/audio/c.mp3')).toBe(true);
    void p.play('/audio/c.mp3');
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.src).toContain('/audio/c.mp3');
  });

  it('plays synchronously a clip already in the cache at start-up', async () => {
    store.set('/audio/d.mp3', mpeg());
    const p = make();
    await flush();
    void p.play('/audio/d.mp3');
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('slow sets playbackRate 0.75, normal resets to 1', async () => {
    const p = make();
    await p.ensureCached('/audio/c.mp3');
    void p.play('/audio/c.mp3', { slow: true });
    expect(audio.playbackRate).toBe(SLOW_RATE);
    void p.play('/audio/c.mp3');
    expect(audio.playbackRate).toBe(1);
  });

  it('an uncached clip is fetched, cached, then played; unavailable rejects', async () => {
    const p = make();
    await p.play('/audio/e.mp3');
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(store.has('/audio/e.mp3')).toBe(true);
    await expect(p.play('/audio/missing.mp3')).rejects.toThrow(
      'Audio unavailable',
    );
  });

  it('without the Cache API it plays from the network', async () => {
    const p = createAudioPlayer({
      audio: audio as unknown as HTMLAudioElement,
      fetchFn: fetchFn as unknown as (url: string) => Promise<Response>,
      cachesApi: undefined,
    });
    expect(await p.ensureCached('/audio/c.mp3')).toBe(false);
    await p.play('/audio/c.mp3');
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it('prefetch caches each url once, at most 3 in flight', async () => {
    let inFlight = 0;
    let max = 0;
    fetchFn.mockImplementation(async () => {
      inFlight++;
      max = Math.max(max, inFlight);
      await flush();
      inFlight--;
      return mpeg();
    });
    const p = make();
    store.set('/audio/pre.mp3', mpeg());
    const urls = [
      '/audio/1.mp3',
      '/audio/2.mp3',
      '/audio/3.mp3',
      '/audio/4.mp3',
      '/audio/5.mp3',
    ];
    p.prefetch([...urls, '/audio/1.mp3']);
    await new Promise((r) => setTimeout(r, 50));
    expect(max).toBe(3);
    expect(fetchFn).toHaveBeenCalledTimes(5);
    expect(urls.every((u) => store.has(u))).toBe(true);
  });

  it('prefetch swallows errors', async () => {
    fetchFn.mockRejectedValue(new Error('offline'));
    make().prefetch(['/audio/1.mp3']);
    await flush();
  });

  it('unlock calls play synchronously on the shared element and swallows a rejection', async () => {
    const rejection = vi.fn();
    window.addEventListener('unhandledrejection', rejection);
    audio.play.mockReturnValue(Promise.reject(new Error('NotSupportedError')));
    const p = make();
    p.unlock();
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.src).toBe('');
    await flush();
    window.removeEventListener('unhandledrejection', rejection);
    expect(rejection).not.toHaveBeenCalled();
  });

  it('unlock first drops a previous clip, so nothing audible plays', () => {
    const removeAttribute = vi.fn(() => void (audio.src = ''));
    const load = vi.fn();
    Object.assign(audio, {
      src: 'http://localhost/audio/old.mp3',
      removeAttribute,
      load,
    });
    make().unlock();
    expect(removeAttribute).toHaveBeenCalledWith('src');
    expect(load).toHaveBeenCalledBefore(audio.play);
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it('clipUrl', () => expect(clipUrl('abc.mp3')).toBe('/audio/abc.mp3'));
});

describe('audio player cached set', () => {
  it('cachedCount and isCached reflect clips cached in memory', async () => {
    const store = new Map<string, Response>([['/audio/x.mp3', mpeg()]]);
    const player = createAudioPlayer({
      audio: { play: vi.fn() } as unknown as HTMLAudioElement,
      fetchFn: async () => mpeg(),
      cachesApi: fakeCaches(store),
    });
    await flush();
    expect(player.isCached('/audio/x.mp3')).toBe(true);
    expect(player.isCached('/audio/y.mp3')).toBe(false);
    expect(player.cachedCount(['/audio/x.mp3', '/audio/y.mp3'])).toBe(1);
    await player.ensureCached('/audio/y.mp3');
    expect(player.cachedCount(['/audio/x.mp3', '/audio/y.mp3'])).toBe(2);
  });
});
