import {
  defineConfig,
  minimal2023Preset,
} from '@vite-pwa/assets-generator/config';

// Padded icons (maskable, Apple) get the slate-blue header colour instead of
// the generator's default white, so the tile reads as one solid colour.
const tile = { background: '#3D5C93' };

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: tile },
    apple: { ...minimal2023Preset.apple, resizeOptions: tile },
  },
  images: ['public/icon.svg'],
});
