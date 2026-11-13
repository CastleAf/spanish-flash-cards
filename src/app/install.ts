export const INSTALL_BANNER_KEY = 'sfc.installBannerHidden';

const IN_APP_BROWSERS = /CriOS|FxiOS|EdgiOS|GSA|FBAN|FBAV|Instagram/;

type StandaloneWindow = Pick<Window, 'matchMedia'> & {
  navigator: { standalone?: boolean };
};

export function isStandalone(
  win: StandaloneWindow = window as unknown as StandaloneWindow,
): boolean {
  return (
    win.matchMedia?.('(display-mode: standalone)').matches === true ||
    win.navigator.standalone === true
  );
}

export function isIosSafari(
  nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator,
): boolean {
  const ua = nav.userAgent;
  if (IN_APP_BROWSERS.test(ua)) return false;
  return (
    /iPhone|iPad|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)
  );
}
