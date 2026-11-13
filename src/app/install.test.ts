import { isIosSafari, isStandalone } from './install';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPAD_MOBILE =
  'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

it.each([
  ['iPhone Safari', IPHONE, 5, true],
  ['iPhone Chrome', `${IPHONE} CriOS/130.0 Mobile`, 5, false],
  ['iPhone Firefox', `${IPHONE} FxiOS/130.0`, 5, false],
  ['iPhone Instagram', `${IPHONE} Instagram 300.0`, 5, false],
  ['iPad mobile Safari', IPAD_MOBILE, 5, true],
  ['iPad Chrome', `${IPAD_MOBILE} CriOS/130.0 Mobile`, 5, false],
  ['iPadOS desktop UA with touch', IPAD_DESKTOP, 5, true],
  ['real Mac without touch', IPAD_DESKTOP, 0, false],
  [
    'Android Chrome',
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36',
    5,
    false,
  ],
])('isIosSafari: %s', (_name, userAgent, maxTouchPoints, expected) => {
  expect(isIosSafari({ userAgent, maxTouchPoints })).toBe(expected);
});

it('isStandalone via display-mode or navigator.standalone', () => {
  const media = (matches: boolean) => () => ({ matches }) as MediaQueryList;
  expect(isStandalone({ matchMedia: media(true), navigator: {} })).toBe(true);
  expect(
    isStandalone({ matchMedia: media(false), navigator: { standalone: true } }),
  ).toBe(true);
  expect(isStandalone({ matchMedia: media(false), navigator: {} })).toBe(false);
});
