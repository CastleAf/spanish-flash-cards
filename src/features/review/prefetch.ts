import { clipUrl } from '../../audio/player';
import type { QueueItem } from '../../domain/session';

/**
 * Word and example clip URLs for a session: every non-new item plus the first
 * `newLimit` new ones, in queue order, without duplicates.
 */
export function sessionClipUrls(
  queue: readonly QueueItem[],
  newLimit = 50,
): string[] {
  const urls = new Set<string>();
  let news = 0;
  for (const { word, isNew } of queue) {
    if (isNew && news++ >= newLimit) continue;
    if (!word.audio) continue;
    urls.add(clipUrl(word.audio.word));
    urls.add(clipUrl(word.audio.example));
  }
  return [...urls];
}
