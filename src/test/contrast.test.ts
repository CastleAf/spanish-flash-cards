import { contrastRatio } from './contrast';
import { readCssVars } from './readCssVars';

test('contrastRatio matches known WCAG values', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 1);
});

test('contrastRatio rejects non-hex input', () => {
  expect(() => contrastRatio('rgba(0,0,0,1)', '#FFFFFF')).toThrow();
  expect(() => contrastRatio('#FFF', '#FFFFFF')).toThrow();
});

test('readCssVars reads only the exact selector block, without the prefix', () => {
  const css =
    ':root { --ds-bg: #F5F6F8; --other: 1px; }\n:root[data-theme="dark"] { --ds-bg: #11141B; }';
  expect(readCssVars(css, ':root')).toEqual({ bg: '#F5F6F8' });
  expect(readCssVars(css, ':root[data-theme="dark"]')).toEqual({
    bg: '#11141B',
  });
});
