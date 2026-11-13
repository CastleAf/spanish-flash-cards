import { sessionClipUrls } from './prefetch';
import { cardIdOf } from '../../domain/ids';
import type { QueueItem } from '../../domain/session';
import { makeWord } from '../../test/fixtures';

function item(i: number, isNew: boolean, withAudio = true): QueueItem {
  const word = makeWord(`p${i}`, i, {
    audio: withAudio ? { word: `w${i}.mp3`, example: `e${i}.mp3` } : undefined,
  });
  return {
    cardId: cardIdOf(word.id, 'es-en'),
    word,
    direction: 'es-en',
    isNew,
  };
}

it('sessionClipUrls covers every due card plus the first 50 new, word and example', () => {
  const due = Array.from({ length: 60 }, (_, i) => item(i, false));
  const fresh = Array.from({ length: 55 }, (_, i) => item(100 + i, true));
  const urls = sessionClipUrls([...due, ...fresh]);
  expect(urls).toHaveLength((60 + 50) * 2);
  expect(urls.slice(0, 4)).toEqual([
    '/audio/w0.mp3',
    '/audio/e0.mp3',
    '/audio/w1.mp3',
    '/audio/e1.mp3',
  ]);
  expect(urls).toContain('/audio/e59.mp3');
  expect(urls).toContain('/audio/e149.mp3');
  expect(urls).not.toContain('/audio/w150.mp3');
});

it('skips words without audio and de-duplicates the other direction of a word', () => {
  const a = item(1, false);
  const reverse: QueueItem = { ...a, direction: 'en-es' };
  const urls = sessionClipUrls([a, item(2, false, false), reverse], 5);
  expect(urls).toEqual(['/audio/w1.mp3', '/audio/e1.mp3']);
});
