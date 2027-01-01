import { money, plain, readAmount, toISO, toDate, typedAmount } from '../src/words';

test('money shows cents only when there are some', () => {
  expect(money(4000)).toBe('R$ 4.000');
  expect(money(386.4)).toBe('R$ 386,40');
  expect(money(1234567.05)).toBe('R$ 1.234.567,05');
  expect(money(0)).toBe('R$ 0');
  expect(money(-12.5, 'USD')).toBe('-US$ 12,50');
});

test.each([
  ['1.240,50', 1240.5],
  ['1240.50', 1240.5],
  ['1,240.50', 1240.5],
  ['1.240', 1240],
  ['R$ 4.000', 4000],
  ['12,5', 12.5],
  ['0,90', 0.9],
  ['', null],
  ['abc', null],
])('reads the amount %s', (typed, amount) => {
  expect(readAmount(typed)).toBe(amount);
});

test('an amount that is shown for editing is read back the same', () => {
  for (const amount of [1240, 1240.5, 0.07, 99999.99]) expect(readAmount(typedAmount(amount))).toBe(amount);
});

test('a date stays the same day', () => {
  expect(toISO(toDate('2026-12-18') as Date)).toBe('2026-12-18');
});

test('names are compared without accents', () => {
  expect(plain('João ')).toBe('joao');
});
