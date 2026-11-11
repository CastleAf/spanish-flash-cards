/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { contrastRatio } from '../test/contrast';
import { readCssVars } from '../test/readCssVars';

const css = readFileSync('src/design/tokens.css', 'utf8');
const light = readCssVars(css, ':root');
const dark = readCssVars(css, ":root[data-theme='dark']");
const themes = { light, dark };

const TEXT_PAIRS: [string, string][] = [
  ['ink', 'bg'],
  ['ink', 'surface'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['header-text', 'header'],
  ['header-muted', 'header'],
  ['on-primary', 'primary'],
  ['primary', 'primary-soft'],
  ['primary', 'surface'],
  ['accent-deep', 'accent-soft'],
  ['accent-deep', 'surface'],
  ['on-accent', 'accent'],
];

const textCases = (['light', 'dark'] as const).flatMap((theme) =>
  TEXT_PAIRS.map(([fg, bg]) => [theme, fg, bg] as const),
);

test.each(textCases)('%s: %s on %s is at least 4.5:1', (theme, fg, bg) => {
  const t = themes[theme];
  expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
});

test.each(['light', 'dark'] as const)(
  '%s: accent on header is at least 3:1',
  (theme) => {
    const t = themes[theme];
    expect(contrastRatio(t.accent, t.header)).toBeGreaterThanOrEqual(3);
  },
);

test('light and dark define exactly the same tokens', () => {
  expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
});

test('light theme uses the spec values', () => {
  expect(light).toMatchObject({
    bg: '#f5f6f8',
    surface: '#ffffff',
    header: '#3d5c93',
    primary: '#34507f',
    accent: '#f0a07a',
  });
});
