import { expect, test } from 'vitest';
import {
  audioFileName,
  buildSsml,
  collectClips,
  isMp3,
  missingAudio,
  planAudio,
  withAudio,
  type Clip,
  type TtsOverride,
} from './audio.ts';

const S = {
  voice: 'es-ES-ElviraNeural',
  format: 'audio-24khz-48kbitrate-mono-mp3',
};
const w = (lemma: string, es: string) => ({ lemma, example: { es, en: 'x' } });
const yAlias: TtsOverride = {
  text: 'y',
  ssml: '<sub alias="i">y</sub>',
  reason: 'r',
};

test('audioFileName is 16 hex chars plus .mp3 and stable', () => {
  expect(audioFileName('perro', S)).toMatch(/^[0-9a-f]{16}\.mp3$/);
  expect(audioFileName('perro', S)).toBe(audioFileName('perro', S));
});

test('audioFileName changes with text, voice, format and override', () => {
  const base = audioFileName('perro', S);
  expect(audioFileName('perra', S)).not.toBe(base);
  expect(
    audioFileName('perro', { ...S, voice: 'es-ES-AlvaroNeural' }),
  ).not.toBe(base);
  expect(
    audioFileName('perro', { ...S, format: 'audio-16khz-32kbitrate-mono-mp3' }),
  ).not.toBe(base);
  expect(
    audioFileName('perro', S, {
      text: 'perro',
      ssml: '<sub alias="pe">perro</sub>',
      reason: 'r',
    }),
  ).not.toBe(base);
});

test('buildSsml escapes XML and wraps in the voice', () => {
  expect(buildSsml('Tom & "Ana" <3 l\'eau', 'V')).toBe(
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-ES"><voice name="V">Tom &amp; &quot;Ana&quot; &lt;3 l&apos;eau</voice></speak>',
  );
});

test('buildSsml uses the override fragment verbatim', () => {
  expect(buildSsml('y', 'V', yAlias)).toBe(
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-ES"><voice name="V"><sub alias="i">y</sub></voice></speak>',
  );
});

test('collectClips dedupes identical texts', () => {
  const { clips, errors } = collectClips(
    [
      w('como', 'Yo como pan todos los días.'),
      w('como', 'Yo como pan todos los días.'),
    ],
    [],
    S,
  );
  expect(errors).toEqual([]);
  expect(clips).toHaveLength(2);
});

test('collectClips treats NFC and NFD forms as one clip', () => {
  const { clips } = collectClips(
    [
      w('corazón', 'Tiene un gran corazón.'),
      w('corazón', 'Tiene un gran corazón.'),
    ],
    [],
    S,
  );
  expect(clips).toHaveLength(2);
  expect(clips.map((c) => c.text)).toContain('corazón'.normalize('NFC'));
});

test('collectClips reports duplicate and stale overrides', () => {
  const { errors } = collectClips(
    [w('y', 'Pan y vino para todos hoy.')],
    [yAlias, yAlias, { text: 'zzz', ssml: 'z', reason: 'r' }],
    S,
  );
  expect(errors).toContain('duplicate override: y');
  expect(errors).toContain('stale override: zzz');
});

test('collectClips applies overrides to file and ssml', () => {
  const { clips } = collectClips(
    [w('y', 'Pan y vino para todos hoy.')],
    [yAlias],
    S,
  );
  const clip = clips.find((c) => c.text === 'y')!;
  expect(clip.file).toBe(audioFileName('y', S, yAlias));
  expect(clip.ssml).toContain('<sub alias="i">y</sub>');
});

test('planAudio splits missing files, orphans and chars', () => {
  const a: Clip = { text: 'ab', file: 'a.mp3', ssml: '' };
  const b: Clip = { text: 'cde', file: 'b.mp3', ssml: '' };
  expect(planAudio([a, b], ['a.mp3', 'old.mp3', 'b.mp3.tmp'])).toEqual({
    toGenerate: [b],
    orphans: ['b.mp3.tmp', 'old.mp3'],
    chars: 3,
  });
});

test('isMp3 accepts ID3 and frame sync, rejects the rest', () => {
  expect(isMp3(new Uint8Array([0x49, 0x44, 0x33, 4]))).toBe(true);
  expect(isMp3(new Uint8Array([0xff, 0xfb, 0x90, 0]))).toBe(true);
  expect(isMp3(new Uint8Array([]))).toBe(false);
  expect(isMp3(new TextEncoder().encode('<?xml'))).toBe(false);
});

test('withAudio stamps both file names', () => {
  expect(withAudio([w('perro', 'El perro come.')], [], S)[0]!.audio).toEqual({
    word: audioFileName('perro', S),
    example: audioFileName('El perro come.', S),
  });
});

test('missingAudio lists each missing file with the word id', () => {
  expect(
    missingAudio(
      [{ id: 'perro-n', audio: { word: 'a.mp3', example: 'b.mp3' } }],
      new Set(['a.mp3']),
    ),
  ).toEqual(['perro-n: missing audio file b.mp3']);
  expect(missingAudio([{ id: 'gato-n' }], new Set())).toEqual([
    'gato-n: no audio field',
  ]);
});

test('missingAudio with an empty set reports every word', () => {
  const words = [
    { id: 'a-prep', audio: { word: 'a.mp3', example: 'b.mp3' } },
    { id: 'y-conj', audio: { word: 'c.mp3', example: 'd.mp3' } },
  ];
  expect(missingAudio(words, new Set())).toHaveLength(4);
});
