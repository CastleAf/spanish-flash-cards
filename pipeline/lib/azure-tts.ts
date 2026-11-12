import { isMp3 } from './audio.ts';

export interface TtsConfig {
  key: string;
  region: string;
  format: string;
}

export interface TtsDeps {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
}

const MAX_RETRIES = 5;

const defaultDeps: TtsDeps = {
  fetch: (...args) => globalThis.fetch(...args),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

const retryable = (status: number) => status === 429 || status >= 500;

/** Synthesizes one SSML document with Azure Speech; retries 429/5xx with backoff. */
export async function synthesize(
  ssml: string,
  cfg: TtsConfig,
  deps: Partial<TtsDeps> = {},
): Promise<Uint8Array> {
  const { fetch, sleep } = { ...defaultDeps, ...deps };
  const url = `https://${cfg.region}.tts.speech.microsoft.com/cognitiveservices/v1`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': cfg.key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': cfg.format,
        'User-Agent': 'spanish-flash-cards-pipeline',
      },
      body: ssml,
    });
    if (res.ok) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (!isMp3(bytes))
        throw new Error(
          `Azure TTS returned ${bytes.length} bytes that are not an MP3`,
        );
      return bytes;
    }
    if (res.status === 401 || res.status === 403)
      throw new Error(
        `Azure TTS ${res.status}: check AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env`,
      );
    if (!retryable(res.status) || attempt === MAX_RETRIES) {
      const body = (await res.text()).slice(0, 200);
      throw new Error(`Azure TTS ${res.status}: ${body}`);
    }
    const retryAfter = Number(res.headers.get('Retry-After'));
    await sleep(retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt);
  }
}

/** Runs `worker` over `items` with at most `concurrency` in flight; stops scheduling after the first failure and rethrows it. */
export async function runPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  let failure: unknown;
  const lane = async () => {
    while (failure === undefined && next < items.length) {
      const item = items[next++]!;
      try {
        await worker(item);
      } catch (e) {
        failure ??= e;
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, lane));
  if (failure !== undefined) throw failure;
}
