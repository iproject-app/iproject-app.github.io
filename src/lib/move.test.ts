import { describe, expect, it } from 'vitest';
import { dividedPayment, moveEffect, moveRefusal } from './move';
import type { Expense, ProjectData } from './types';

const entry = (over: Partial<Expense>): Expense => ({
  id: 'e', date: '2026-10-16', category: 'Materials', payer: 'Ana', payee: 'Marcos Pereira', description: '', amount: 100, ...over,
});
const project = (expenses: Expense[], over: Partial<ProjectData> = {}): ProjectData => ({
  slug: 'flooring', name: 'Flooring', currency: 'BRL', customCategories: [], contacts: [], expenses, ...over,
});

describe('moveEffect', () => {
  const bill = entry({ id: 'b', kind: 'bill' });
  it('counts the payments that go with a bill', () => {
    const all = [bill, entry({ id: 'p', linkedTo: 'b' }), entry({ id: 'q', linkedTo: 'b' }), entry({ id: 'r' })];
    expect(moveEffect(bill, project(all))).toEqual({ kind: 'payments', count: 2 });
    expect(moveEffect(bill, project([bill]))).toBeNull();
  });
  it('names the bill that a payment leaves', () => {
    const payment = entry({ linkedTo: 'b', category: 'Labor' });
    expect(moveEffect(payment, project([bill, payment], { plannedLabor: 900 }))).toEqual({ kind: 'bill', bill });
  });
  it('mentions the contract only for labor in a project that has one', () => {
    const labor = entry({ category: 'labor ' });
    expect(moveEffect(labor, project([labor], { plannedLabor: 900 }))).toEqual({ kind: 'contract' });
    expect(moveEffect(labor, project([labor]))).toBeNull();
    expect(moveEffect(entry({}), project([], { plannedLabor: 900 }))).toBeNull();
  });
});

it.each([
  [409, { error: 'revision conflict' }, 'stale'],
  [428, { error: 'revision required' }, 'stale'],
  [409, { error: 'divided', payment: 'p' }, 'divided'],
  [409, { error: 'receipt missing' }, 'receipt'],
  [409, { error: 'receipt storage unavailable' }, 'receipt'],
  [403, { error: 'forbidden' }, 'forbidden'],
  [404, { error: 'no entry' }, 'gone'],
  [404, { error: 'no project' }, 'gone'],
  [404, '<html>', 'failed'],
  [500, null, 'failed'],
  [undefined, undefined, 'failed'],
])('reads %s %j as %s', (status, body, kind) => {
  expect(moveRefusal(status, body)).toBe(kind);
});

it('finds the divided payment that the server names', () => {
  const payment = entry({ id: 'p' });
  expect(dividedPayment({ payment: 'p' }, project([payment]))).toBe(payment);
  expect(dividedPayment({}, project([payment]))).toBeUndefined();
});
