// Keep in sync with the inline pre-paint script in index.html.
export const THEME_STORAGE_KEY = 'sfc.theme';

export type ThemePreference = 'light' | 'dark' | 'system';
export type Theme = 'light' | 'dark';

type ThemeStorage = Pick<Storage, 'getItem'>;
type ThemeMedia = Pick<
  MediaQueryList,
  'matches' | 'addEventListener' | 'removeEventListener'
>;

export function readThemePreference(
  storage: ThemeStorage | null,
): ThemePreference {
  try {
    const value = storage?.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): Theme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light';
  return preference;
}

export function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function setThemePreference(
  pref: ThemePreference,
  storage: Pick<Storage, 'setItem'> | null,
  root: HTMLElement,
  media: Pick<MediaQueryList, 'matches'>,
): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // storage unavailable: still apply for this session
  }
  root.dataset.theme = resolveTheme(pref, media.matches);
}

export function startThemeSync(
  root: HTMLElement,
  storage: ThemeStorage | null,
  media: ThemeMedia,
): () => void {
  const apply = () => {
    root.dataset.theme = resolveTheme(
      readThemePreference(storage),
      media.matches,
    );
  };
  apply();
  media.addEventListener('change', apply);
  return () => media.removeEventListener('change', apply);
}
