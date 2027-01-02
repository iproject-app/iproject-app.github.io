import { describe, expect, it } from 'vitest';
import { addUp, canBePart, canHold, fullName, grouped, shortName } from './subcontracts';
import type { Expense, Project, ProjectData } from './types';

const project = (slug: string, name: string, partOf: string | null = null, role: Project['role'] = 'owner'): Project =>
  ({ slug, name, partOf, role, expenseCount: 0, total: 0 });
const house = project('house', 'Beach house');
const floor = project('floor', 'Beach house - Flooring', 'house');
const wires = project('wires', 'Electrical', 'house');
const trip = project('trip', 'A trip');

const entry = (amount: number, category: string, more: Partial<Expense> = {}): Expense =>
  ({ id: `${category}${amount}`, date: '2026-10-02', category, payer: 'Ana', payee: 'Rui', description: '', amount, ...more });
const data = (expenses: Expense[], more: Partial<ProjectData> = {}): ProjectData =>
  ({ slug: 'x', name: 'X', currency: 'BRL', expenses, customCategories: [], contacts: [], ...more });

describe('groups', () => {
  it('puts subcontracts under their project, by name', () => {
    expect(grouped([wires, house, floor, trip])).toEqual([
      { project: trip, parts: [] },
      { project: house, parts: [floor, wires] },
    ]);
  });

  it('shows a subcontract by itself when its project is not in the list', () => {
    expect(grouped([floor]).map((g) => g.project)).toEqual([floor]);
  });

  it.each([
    ['Beach house - Flooring', 'Flooring'],
    ['beach house: Roof', 'Roof'],
    ['Beach house', 'Beach house'],
    ['Beach houses - Roof', 'Beach houses - Roof'],
    ['Beach house -', 'Beach house -'],
    ['Garden', 'Garden'],
  ])('calls %s %s inside Beach house', (name, short) => {
    expect(shortName(name, 'Beach house')).toBe(short);
  });

  it('names the project once outside of it', () => {
    const all = [house, floor, wires, trip];
    expect(all.map((p) => fullName(p, all))).toEqual(['Beach house', 'Beach house - Flooring', 'Beach house - Electrical', 'A trip']);
  });

  it('offers only what the server allows', () => {
    const theirs = project('theirs', 'Theirs', null, 'member');
    const other = project('other', 'Other house');
    const inOther = project('shed', 'Shed', 'other');
    const all = [house, floor, wires, trip, theirs, other, inOther];
    expect(canHold(all, 'trip').map((p) => p.slug)).toEqual(['house', 'other']);
    expect(canBePart(all, 'house').map((p) => p.slug)).toEqual(['trip', 'floor', 'wires']);
  });
});

describe('totals', () => {
  it('adds labor, materials and the rest to what is paid, without the bills', () => {
    const bill = entry(500, 'Materials', { id: 'b', kind: 'bill' });
    const t = addUp([
      data([entry(1000, 'Labor'), entry(200, 'materials'), bill, entry(300, 'Materials', { linkedTo: 'b' })]),
      data([entry(10, 'Materials', { currency: 'USD', fxRate: 5 }), entry(40, 'Food'), entry(-15, 'Refund')]),
    ]);
    expect(t).toMatchObject({ paid: 1575, labor: 1000, materials: 550, other: 25, bills: 200, contracts: 0, outstanding: 200, hasContract: false });
  });

  it('does not let money paid over one contract pay for another', () => {
    const t = addUp([data([entry(900, 'Labor')], { plannedLabor: 500 }), data([entry(100, 'Labor')], { plannedLabor: 1000 })]);
    expect(t).toMatchObject({ contracts: 900, outstanding: 900, hasContract: true });
  });

  it('gives the date of the last payment, and none when there is only a bill or a refund', () => {
    expect(addUp([data([entry(1, 'Labor', { date: '2026-10-09' })]), data([entry(1, 'Food', { date: '2026-11-01' })])]).last).toBe('2026-11-01');
    expect(addUp([data([entry(5, 'Labor', { kind: 'bill' }), entry(-5, 'Refund')])]).last).toBeNull();
  });
});
