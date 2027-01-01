import type { ProjectData } from '../../src/lib/types';
import { find } from '../src/find';

const e = { payer: 'Ana Duarte', currency: 'BRL', category: 'Materials' };
const flooring: ProjectData = {
  slug: 'flooring', name: 'Flooring', currency: 'BRL', customCategories: [], contacts: [], plannedLabor: 48000,
  expenses: [
    { ...e, id: 'tile', date: '2026-12-11', payee: 'Casa Norte', description: 'Floor tile', amount: 1240 },
    { ...e, id: 'stone', date: '2026-12-09', payee: 'Pedra Clara', description: 'Stone', amount: 2860, kind: 'bill' },
    { ...e, id: 'joao', date: '2026-11-06', payee: 'João Lima', description: 'Sand', amount: 124.5 },
  ],
};
const ids = (text: string) => find(text, [flooring], []).entries.map(({ entry }) => entry.id);

test.each(['1240', '1.240', '1.240,00', 'R$ 1.240', 'casa', 'tile norte', 'December 11'])('%s finds the tile', (text) => {
  expect(ids(text)).toContain('tile');
});
test('an amount finds only that amount', () => {
  expect(ids('1240')).toEqual(['tile']);
  expect(ids('124,50')).toEqual(['joao']);
});
test('names are found without accents', () => expect(ids('joao')).toEqual(['joao']));
test('not paid finds the bills that are open', () => expect(ids('not paid')).toEqual(['stone']));
test('the total leaves bills out', () => expect(find('duarte', [flooring], []).paid).toBe(1364.5));
test('the price finds the contract', () => expect(find('48.000', [flooring], []).contracts).toHaveLength(1));
test('nothing typed finds nothing', () => expect(ids('  ')).toEqual([]));
