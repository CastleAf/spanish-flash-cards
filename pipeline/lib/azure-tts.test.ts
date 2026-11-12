import { expect, test } from 'vitest';
import { runPool, synthesize, type TtsConfig } from './azure-tts.ts';

const MP3 = new Uint8Array([0x49, 0x44, 0x33, 0]);
const cfg: TtsConfig = {
  key: 'k',
  region: 'westeurope',
  format: 'audio-24khz-48kbitrate-mono-mp3',
};

function fakeDeps(responses: (() => Response)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const sleeps: number[] = [];
  const queue = [...responses];
  return {
    calls,
    sleeps,
    deps: {
      fetch: (async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return queue.shift()!();
      }) as unknown as typeof fetch,
      sleep: async (ms: number) => {
        sleeps.push(ms);
      },
    },
  };
}
const ok = () => () => new Response(MP3, { status: 200 });
const status =
  (s: number, headers: Record<string, string> = {}) =>
  () =>
    new Response('err', { status: s, headers });

test('synthesize posts SSML to the regional endpoint', async () => {
  const f = fakeDeps([ok()]);
  const result = await synthesize('<speak/>', cfg, f.deps);
  expect(result).toEqual(MP3);
  expect(f.calls[0]!.url).toBe(
    'https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1',
  );
  expect(f.calls[0]!.init.method).toBe('POST');
  expect(f.calls[0]!.init.headers).toMatchObject({
    'Ocp-Apim-Subscription-Key': 'k',
    'Content-Type': 'application/ssml+xml',
    'X-Microsoft-OutputFormat': cfg.format,
    'User-Agent': 'spanish-flash-cards-pipeline',
  });
  expect(f.calls[0]!.init.body).toBe('<speak/>');
});

test('synthesize retries 429 and 5xx with backoff', async () => {
  const f = fakeDeps([status(429), status(503), ok()]);
  await expect(synthesize('<speak/>', cfg, f.deps)).resolves.toEqual(MP3);
  expect(f.sleeps).toEqual([1000, 2000]);
});

test('synthesize honours Retry-After', async () => {
  const f = fakeDeps([status(429, { 'Retry-After': '7' }), ok()]);
  await synthesize('<speak/>', cfg, f.deps);
  expect(f.sleeps).toEqual([7000]);
});

test('synthesize gives up after 5 retries', async () => {
  const f = fakeDeps(Array.from({ length: 6 }, () => status(500)));
  await expect(synthesize('<speak/>', cfg, f.deps)).rejects.toThrow('500');
  expect(f.calls).toHaveLength(6);
});

test('synthesize does not retry auth errors', async () => {
  const f = fakeDeps([status(401)]);
  const err = synthesize('<speak/>', cfg, f.deps);
  await expect(err).rejects.toThrow('401');
  await expect(err).rejects.toThrow('AZURE_SPEECH_KEY');
  expect(f.calls).toHaveLength(1);
  expect(f.sleeps).toEqual([]);
});

test('synthesize rejects a 200 that is not MP3', async () => {
  const f = fakeDeps([() => new Response('<?xml', { status: 200 })]);
  await expect(synthesize('<speak/>', cfg, f.deps)).rejects.toThrow(
    'not an MP3',
  );
});

test('runPool never exceeds the concurrency', async () => {
  let inFlight = 0;
  let max = 0;
  const done: number[] = [];
  await runPool(
    Array.from({ length: 10 }, (_, i) => i),
    4,
    async (i) => {
      inFlight++;
      max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      done.push(i);
    },
  );
  expect(max).toBeLessThanOrEqual(4);
  expect(done).toHaveLength(10);
});

test('runPool stops scheduling after the first failure and rethrows', async () => {
  const started: number[] = [];
  await expect(
    runPool([0, 1, 2, 3, 4], 1, async (i) => {
      started.push(i);
      if (i === 2) throw new Error('boom');
    }),
  ).rejects.toThrow('boom');
  expect(started).toEqual([0, 1, 2]);
});
