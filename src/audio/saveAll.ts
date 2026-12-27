import type { Word } from '../domain/types';
import { clipUrl, type AudioPlayer } from './player';

/** Size of all clips in MB; update when the audio changes. */
export const AUDIO_TOTAL_MB = 157;
const CONCURRENCY = 3;

export function allClipUrls(words: readonly Word[]): string[] {
  const urls = new Set<string>();
  for (const w of words) {
    if (!w.audio) continue;
    urls.add(clipUrl(w.audio.word));
    urls.add(clipUrl(w.audio.example));
  }
  return [...urls];
}

export type SaveAllResult = {
  status: 'done' | 'cancelled' | 'failed';
  saved: number;
  total: number;
};

export async function saveAllClips(
  player: AudioPlayer,
  urls: readonly string[],
  opts: {
    onProgress(saved: number, total: number): void;
    signal: AbortSignal;
  },
): Promise<SaveAllResult> {
  const total = urls.length;
  const queue = urls.filter((u) => !player.isCached(u));
  let saved = total - queue.length;
  let failed = false;
  opts.onProgress(saved, total);

  const worker = async () => {
    while (!failed && !opts.signal.aborted) {
      const url = queue.shift();
      if (url === undefined) return;
      let ok = false;
      try {
        ok = await player.ensureCached(url);
      } catch {
        ok = false;
      }
      if (!ok) {
        failed = true;
        return;
      }
      saved++;
      opts.onProgress(saved, total);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const status = failed ? 'failed' : saved < total ? 'cancelled' : 'done';
  return { status, saved, total };
}
