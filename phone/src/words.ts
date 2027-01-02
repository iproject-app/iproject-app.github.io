import { toBRL } from '../../src/lib/bills';
import type { Expense } from '../../src/lib/types';

const SIGNS: Record<string, string> = { BRL: 'R$', USD: 'US$', EUR: '€', GBP: '£', CAD: 'CA$' };
export const sign = (currency = 'BRL') => SIGNS[currency] ?? currency;

/** R$ 4.000, or R$ 386,40 when there are cents. */
export function money(amount: number, currency = 'BRL'): string {
  const cents = Math.round(Math.abs(amount) * 100);
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  const rest = cents % 100;
  return `${amount < 0 && cents ? '-' : ''}${sign(currency)} ${whole}${rest ? `,${String(rest).padStart(2, '0')}` : ''}`;
}

/** 4.000, for a line with more amounts. */
export const whole = (amount: number) => money(Math.round(amount)).replace('R$ ', '');

/** An entry in its own currency. */
export const amountOf = (entry: Expense) => money(entry.amount, entry.currency);
export const sumOf = (entries: Expense[]) => entries.reduce((sum, entry) => sum + toBRL(entry), 0);

/** Reads 1.240,50 and 1240.50 and 1,240.50. Null when it is not an amount. */
export function readAmount(text: string): number | null {
  const typed = text.replace(/[^\d.,]/g, '');
  if (!/\d/.test(typed)) return null;
  const cents = /[.,](\d{1,2})$/.exec(typed);
  const whole = (cents ? typed.slice(0, cents.index) : typed).replace(/[.,]/g, '');
  const amount = Number(`${whole || '0'}.${cents ? cents[1] : '0'}`);
  return Number.isFinite(amount) ? amount : null;
}

/** What goes in the amount field: 1240,5 is shown as 1240,50. */
export const typedAmount = (amount: number | null) =>
  amount === null ? '' : (Number.isInteger(amount) ? String(amount) : amount.toFixed(2).replace('.', ','));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function toDate(iso: string): Date | null {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
}
export const toISO = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const thisYear = () => new Date().getFullYear();

/** Dec 18, with the year when it is another one. */
export function shortDay(iso: string): string {
  const date = toDate(iso);
  if (!date) return 'No date';
  const year = date.getFullYear();
  return `${MONTHS[date.getMonth()].slice(0, 3)} ${date.getDate()}${year === thisYear() ? '' : `, ${year}`}`;
}
/** December 18, 2026 */
export function longDay(iso: string): string {
  const date = toDate(iso);
  return date ? `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}` : 'No date';
}
/** Friday, November 20 */
export function weekDay(iso: string): string {
  const date = toDate(iso);
  return date ? `${DAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}` : 'No date';
}
/** December 2026 */
export function monthOf(iso: string): string {
  const date = toDate(iso);
  return date ? `${MONTHS[date.getMonth()]} ${date.getFullYear()}` : 'No date';
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Without accents or capitals, so that Joao finds João. */
export const plain = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
