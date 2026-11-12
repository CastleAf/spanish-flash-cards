import type { AudioSettings } from './lib/audio.ts';

export const VOICE = 'es-ES-ElviraNeural';
export const OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';
export const AUDIO_DIR = 'public/audio';
export const OVERRIDES_PATH = 'data/curated/tts-overrides.json';
export const AUDIO_SETTINGS: AudioSettings = {
  voice: VOICE,
  format: OUTPUT_FORMAT,
};
