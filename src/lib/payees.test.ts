import { describe, expect, it } from 'vitest';
import type { Expense } from './types';
import { byPayee, weeklyPayments } from './payees';

let n = 0;
const pay = (date: string, amount = 100, over: Partial<Expense> = {}): Expense => ({
  id: `e${n++}`,
  date,
  amount,
  category: 'Labor',
  payer: 'Ana',
  payee: 'Marcos',
  description: '',
  kind: 'expense',
  ...over,
});

describe('byPayee', () => {
  it('totals payments per payee, largest first', () => {
    expect(
      byPayee([
        pay('2026-09-04', 100),
        pay('2026-09-11', 50),
        pay('2026-09-04', 900, { payee: 'Casa do Piso' }),
      ]),
    ).toEqual([
      { payee: 'Casa do Piso', total: 900, payments: 1, bills: 0 },
      { payee: 'Marcos', total: 150, payments: 2, bills: 0 },
    ]);
  });

  it('counts a bill but leaves it out of the total', () => {
    expect(byPayee([pay('2026-09-04', 700, { kind: 'bill' })])).toEqual([
      { payee: 'Marcos', total: 0, payments: 0, bills: 1 },
    ]);
  });

  it('converts foreign payments to BRL', () => {
    expect(
      byPayee([pay('2026-09-04', 10, { currency: 'USD', fxRate: 5 })])[0].total,
    ).toBe(50);
  });

  it('groups entries with no payee under an empty name', () => {
    expect(byPayee([pay('2026-09-04', 10, { payee: '' })])[0].payee).toBe('');
  });
});

describe('weeklyPayments', () => {
  const fridays = ['2026-09-04', '2026-09-11', '2026-09-18', '2026-09-25', '2026-10-02'];

  it('reports the week with no payment', () => {
    const weeks = weeklyPayments([...fridays, '2026-10-16'].map((d) => pay(d)));
    expect(weeks?.filter((w) => !w.paid).map((w) => w.ending)).toEqual(['2026-10-09']);
    expect(weeks).toHaveLength(7);
  });

  it('counts a payment made a day early towards the same week', () => {
    const weeks = weeklyPayments(
      ['2026-09-04', '2026-09-10', '2026-09-18', '2026-09-25', '2026-10-02'].map((d) => pay(d)),
    );
    expect(weeks?.every((w) => w.paid)).toBe(true);
  });

  it('adds up several payments in one week', () => {
    const weeks = weeklyPayments([...fridays.map((d) => pay(d)), pay('2026-09-18', 40)]);
    expect(weeks?.find((w) => w.ending === '2026-09-18')?.total).toBe(140);
  });

  it('is null for fewer than five payments', () => {
    expect(weeklyPayments(fridays.slice(0, 4).map((d) => pay(d)))).toBeNull();
  });

  it('is null when payments are not weekly', () => {
    expect(
      weeklyPayments(
        ['2026-01-02', '2026-02-06', '2026-03-06', '2026-04-03', '2026-05-01'].map((d) => pay(d)),
      ),
    ).toBeNull();
  });

  it('ignores bills', () => {
    const bills = fridays.map((d) => pay(d, 100, { kind: 'bill' }));
    expect(weeklyPayments(bills)).toBeNull();
  });

  it('ignores a payment with an unreadable date', () => {
    expect(weeklyPayments([...fridays.map((d) => pay(d)), pay('')])).toHaveLength(5);
  });
});
