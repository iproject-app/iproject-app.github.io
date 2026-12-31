import { isBill, toBRL } from './bills';
import { addDays } from './schedule';
import type { Expense } from './types';

export interface PayeeTotal {
  payee: string;
  /** BRL paid. Bills are money owed, so they are counted but not summed. */
  total: number;
  payments: number;
  bills: number;
}

export interface PaymentWeek {
  /** ISO date of the last day of the week. */
  ending: string;
  paid: boolean;
  total: number;
}

const MIN_PAYMENTS = 5;
const MIN_WEEKS_PAID = 0.75;
const DAY_MS = 86_400_000;

/** Entries grouped by payee, largest total first. Entries with no payee are
 *  grouped under an empty string. */
export function byPayee(expenses: Expense[]): PayeeTotal[] {
  const acc = new Map<string, PayeeTotal>();
  for (const e of expenses) {
    const payee = (e.payee || '').trim();
    const row = acc.get(payee) ?? { payee, total: 0, payments: 0, bills: 0 };
    if (isBill(e)) {
      row.bills += 1;
    } else {
      row.payments += 1;
      row.total += toBRL(e);
    }
    acc.set(payee, row);
  }
  return [...acc.values()].sort(
    (a, b) => b.total - a.total || a.payee.localeCompare(b.payee),
  );
}

/** Days since the epoch, or null when the date is not a real YYYY-MM-DD. */
function dayNumber(iso: string): number | null {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(`${iso}T00:00:00Z`) : NaN;
  return Number.isNaN(ms) ? null : ms / DAY_MS;
}

/** One row per week between the first and last payment, or null when the
 *  payments do not follow a weekly pattern. A week ends on the weekday that is
 *  paid most often, so a payment made a day early still covers its week. */
export function weeklyPayments(expenses: Expense[]): PaymentWeek[] | null {
  const payments = expenses.flatMap((e) => {
    const day = isBill(e) ? null : dayNumber(e.date);
    return day == null ? [] : [{ day, amount: toBRL(e) }];
  });
  if (payments.length < MIN_PAYMENTS) return null;

  const perWeekday = Array<number>(7).fill(0);
  for (const p of payments) perWeekday[p.day % 7] += 1;
  const payday = perWeekday.indexOf(Math.max(...perWeekday));

  const totals = new Map<number, number>();
  for (const p of payments) {
    const ending = p.day + ((payday - (p.day % 7) + 7) % 7);
    totals.set(ending, (totals.get(ending) ?? 0) + p.amount);
  }
  const first = Math.min(...totals.keys());
  const last = Math.max(...totals.keys());
  const count = (last - first) / 7 + 1;
  if (totals.size < MIN_PAYMENTS - 1 || totals.size / count < MIN_WEEKS_PAID) return null;

  const firstISO = new Date(first * DAY_MS).toISOString().slice(0, 10);
  return Array.from({ length: count }, (_, i) => ({
    ending: addDays(firstISO, i * 7),
    paid: totals.has(first + i * 7),
    total: totals.get(first + i * 7) ?? 0,
  }));
}
