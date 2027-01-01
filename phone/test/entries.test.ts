import type { Expense, ProjectData } from '../../src/lib/types';
import { add, Changed, contractOf, edit, remove, repeatOf, usualPayer } from '../src/entries';

const entry = (id: string, more: Partial<Expense> = {}): Expense => ({
  id, date: '2026-12-11', category: 'Labor', payer: 'Ana Duarte', payee: 'Marcos Pereira', description: 'Weekly payment', amount: 4000, currency: 'BRL', kind: 'expense', ...more,
});
const project = (expenses: Expense[], more: Partial<ProjectData> = {}): ProjectData => ({
  slug: 'flooring', name: 'Flooring', currency: 'BRL', expenses, customCategories: [], contacts: [], ...more,
});

test('adding the same entry twice leaves one', () => {
  const change = add(entry('a'));
  expect(change(change(project([]))).expenses).toHaveLength(1);
});

test('an edit keeps what somebody else added', () => {
  const before = entry('a');
  const after = edit(before, { ...before, amount: 4100 })(project([before, entry('b')]));
  expect(after.expenses.map((e) => [e.id, e.amount])).toEqual([['a', 4100], ['b', 4000]]);
});

test('an edit stops when somebody else changed the same entry', () => {
  const before = entry('a');
  const now = project([{ ...before, amount: 3000 }]);
  expect(() => edit(before, { ...before, amount: 4100 })(now)).toThrow(Changed);
  expect(() => remove(before)(now)).toThrow(Changed);
});

test('an edit that was saved already can be sent again', () => {
  const before = entry('a');
  const change = edit(before, { ...before, amount: 4100 });
  expect(change(change(project([before]))).expenses[0].amount).toBe(4100);
});

test('a name that a contact is also known by is saved as the contact', () => {
  const known = project([], { contacts: [{ id: 'c', name: 'Marcos Pereira', aliases: ['Marcao'] }] });
  expect(add(entry('a', { payee: 'marcao' }))(known).expenses[0].payee).toBe('Marcos Pereira');
});

test('the same amount and date is a possible repeat, and a bill with its payment is not', () => {
  const bill = entry('bill', { kind: 'bill' });
  const paid = entry('paid', { linkedTo: 'bill' });
  expect(repeatOf(paid, [project([bill, paid])])).toBeNull();
  expect(repeatOf(entry('a'), [project([entry('a'), entry('b')])])?.entry.id).toBe('b');
  expect(repeatOf(entry('a'), [project([entry('a'), entry('b', { date: '2026-12-18' })])])).toBeNull();
});

test('the contract counts labor that is paid, and covers the plan from the start', () => {
  const contract = contractOf(
    project([entry('a'), entry('b'), entry('bill', { kind: 'bill' }), entry('tile', { category: 'Materials' })], {
      plannedLabor: 12000, contractWeeks: 3, contractStartDate: '2026-12-04',
    }),
  );
  expect(contract).toMatchObject({ agreed: 12000, paid: 8000, toGo: 4000 });
  expect(contract?.plan.map((row) => row.covered)).toEqual([true, true, false]);
});

test('a project without a price has no contract', () => {
  expect(contractOf(project([], { plannedLabor: 0 }))).toBeNull();
});

test('the usual payer is who pays most often', () => {
  expect(usualPayer(project([entry('a'), entry('b'), entry('c', { payer: 'Leo Duarte' })]))).toBe('Ana Duarte');
  expect(usualPayer(undefined)).toBe('');
});
