/// <reference types="node" />
import { readFileSync } from 'node:fs';
import {
  THEME_STORAGE_KEY,
  readThemePreference,
  resolveTheme,
  setThemePreference,
  startThemeSync,
} from './theme';

function fakeMedia(matches: boolean) {
  let listener: (() => void) | undefined;
  return {
    matches,
    addEventListener: vi.fn((_type: string, fn: () => void) => {
      listener = fn;
    }),
    removeEventListener: vi.fn(),
    fire() {
      listener?.();
    },
    get listener() {
      return listener;
    },
  };
}

test('stored values are read; anything else means system', () => {
  expect(readThemePreference({ getItem: () => 'dark' })).toBe('dark');
  expect(readThemePreference({ getItem: () => 'light' })).toBe('light');
  expect(readThemePreference({ getItem: () => 'blue' })).toBe('system');
  expect(readThemePreference({ getItem: () => null })).toBe('system');
  expect(readThemePreference(null)).toBe('system');
  expect(
    readThemePreference({
      getItem: () => {
        throw new Error('denied');
      },
    }),
  ).toBe('system');
});

test('resolveTheme follows the system only for "system"', () => {
  expect(resolveTheme('system', true)).toBe('dark');
  expect(resolveTheme('system', false)).toBe('light');
  expect(resolveTheme('light', true)).toBe('light');
  expect(resolveTheme('dark', false)).toBe('dark');
});

test('system preference follows live appearance changes', () => {
  const root = document.createElement('html');
  const media = fakeMedia(true);
  startThemeSync(root, { getItem: () => null }, media);
  expect(root.dataset.theme).toBe('dark');
  media.matches = false;
  media.fire();
  expect(root.dataset.theme).toBe('light');
});

test('an explicit preference ignores appearance changes', () => {
  const root = document.createElement('html');
  const media = fakeMedia(true);
  startThemeSync(root, { getItem: () => 'light' }, media);
  expect(root.dataset.theme).toBe('light');
  media.fire();
  expect(root.dataset.theme).toBe('light');
});

test('unsubscribe removes the listener', () => {
  const media = fakeMedia(false);
  const stop = startThemeSync(document.createElement('html'), null, media);
  stop();
  expect(media.removeEventListener).toHaveBeenCalledWith(
    'change',
    media.listener,
  );
});

test('index.html sets the theme in an inline script before the app bundle', () => {
  const html = readFileSync('index.html', 'utf8');
  expect(html.indexOf(THEME_STORAGE_KEY)).toBeGreaterThan(-1);
  expect(html.indexOf(THEME_STORAGE_KEY)).toBeLessThan(
    html.indexOf('<script type="module"'),
  );
});

test('setThemePreference stores and applies immediately', () => {
  const root = document.createElement('html');
  const setItem = vi.fn();
  setThemePreference('dark', { setItem }, root, { matches: false });
  expect(setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'dark');
  expect(root.dataset.theme).toBe('dark');
  setThemePreference('system', { setItem }, root, { matches: false });
  expect(root.dataset.theme).toBe('light');
  setThemePreference('dark', null, root, { matches: false });
  expect(root.dataset.theme).toBe('dark');
});
