jest.mock('../src/signin', () => ({}));
jest.mock('../src/Sheet', () => ({}));
import { looks, type LookName } from '../src/look';
import { initials } from '../src/you';

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

test.each(Object.keys(looks) as LookName[])('every text can be read on %s', (name) => {
  const look = looks[name];
  for (const behind of ['back', 'sheet'] as const)
    for (const text of ['text', 'soft', 'ask', 'gone'] as const) expect([name, behind, text, contrast(look[text], look[behind]) >= 4.5]).toEqual([name, behind, text, true]);
  for (const button of ['quiet', 'low'] as const) expect(contrast(look.text, look[button])).toBeGreaterThanOrEqual(4.5);
});

test.each([['Ana Prado', 'AP'], ['Ana Maria do Prado', 'AP'], ['Élio', 'É'], ['', 'A']])('the initials of "%s" are %s', (name, letters) => {
  expect(initials({ name, email: 'ana@example.com' })).toBe(letters);
});
