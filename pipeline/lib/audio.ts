import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { Word } from '../schema.ts';

export const TtsOverrideSchema = z.object({
  text: z.string().min(1),
  ssml: z.string().min(1),
  reason: z.string().min(1),
});
export type TtsOverride = z.infer<typeof TtsOverrideSchema>;

export interface AudioSettings {
  voice: string;
  format: string;
}

export interface Clip {
  text: string;
  file: string;
  ssml: string;
}

type Spoken = Pick<Word, 'lemma' | 'example'>;

export function normalizeText(text: string): string {
  return text.normalize('NFC').trim();
}

export function audioFileName(
  text: string,
  s: AudioSettings,
  override?: TtsOverride,
): string {
  const key = JSON.stringify({
    text,
    voice: s.voice,
    format: s.format,
    ssml: override?.ssml ?? null,
  });
  return createHash('sha256').update(key).digest('hex').slice(0, 16) + '.mp3';
}

const XML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

export function buildSsml(
  text: string,
  voice: string,
  override?: TtsOverride,
): string {
  const body = override
    ? override.ssml
    : text.replace(/[&<>"']/g, (c) => XML_ESCAPES[c]!);
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-ES"><voice name="${voice}">${body}</voice></speak>`;
}

function clipFor(
  text: string,
  overrides: Map<string, TtsOverride>,
  s: AudioSettings,
): Clip {
  const t = normalizeText(text);
  const override = overrides.get(t);
  return {
    text: t,
    file: audioFileName(t, s, override),
    ssml: buildSsml(t, s.voice, override),
  };
}

function overrideMap(overrides: TtsOverride[]): Map<string, TtsOverride> {
  return new Map(overrides.map((o) => [normalizeText(o.text), o]));
}

export function collectClips(
  words: Spoken[],
  overrides: TtsOverride[],
  s: AudioSettings,
): { clips: Clip[]; errors: string[] } {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const o of overrides) {
    const t = normalizeText(o.text);
    if (seen.has(t)) errors.push(`duplicate override: ${t}`);
    seen.add(t);
  }
  const byText = overrideMap(overrides);
  const clips = new Map<string, Clip>();
  for (const w of words)
    for (const text of [w.lemma, w.example.es]) {
      const clip = clipFor(text, byText, s);
      clips.set(clip.text, clip);
    }
  for (const t of byText.keys())
    if (!clips.has(t)) errors.push(`stale override: ${t}`);
  const sorted = [...clips.values()].sort((a, b) =>
    a.file < b.file ? -1 : a.file > b.file ? 1 : 0,
  );
  return { clips: sorted, errors };
}

export function planAudio(
  clips: Clip[],
  existingFiles: string[],
): { toGenerate: Clip[]; orphans: string[]; chars: number } {
  const existing = new Set(existingFiles);
  const referenced = new Set(clips.map((c) => c.file));
  const toGenerate = clips.filter((c) => !existing.has(c.file));
  return {
    toGenerate,
    orphans: existingFiles.filter((f) => !referenced.has(f)).sort(),
    chars: toGenerate.reduce((n, c) => n + c.text.length, 0),
  };
}

export function isMp3(bytes: Uint8Array): boolean {
  if (bytes.length < 3) return false;
  const id3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const frameSync = bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0;
  return id3 || frameSync;
}

export function withAudio<W extends Spoken>(
  words: W[],
  overrides: TtsOverride[],
  s: AudioSettings,
): (W & { audio: { word: string; example: string } })[] {
  const byText = overrideMap(overrides);
  return words.map((w) => ({
    ...w,
    audio: {
      word: clipFor(w.lemma, byText, s).file,
      example: clipFor(w.example.es, byText, s).file,
    },
  }));
}

export function missingAudio(
  words: Pick<Word, 'id' | 'audio'>[],
  existingFiles: Set<string>,
): string[] {
  return words.flatMap((w) => {
    if (!w.audio) return [`${w.id}: no audio field`];
    return [w.audio.word, w.audio.example]
      .filter((f) => !existingFiles.has(f))
      .map((f) => `${w.id}: missing audio file ${f}`);
  });
}
