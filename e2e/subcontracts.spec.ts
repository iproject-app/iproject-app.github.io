import { test, expect } from '@playwright/test';

test('a project shows its subcontracts, and one of them opens', async ({ page }) => {
  const paid = (id: string, amount: number, category: string) => ({
    id, date: '2026-05-22', category, payer: 'Ana', payee: 'Rui', description: '', amount, currency: 'BRL', kind: 'expense',
  });
  const empty = { currency: 'BRL', customCategories: [], contacts: [], revision: 1, expenses: [] };
  const stored: Record<string, object> = {
    house: { ...empty, slug: 'house', name: 'Beach house' },
    floor: { ...empty, slug: 'floor', name: 'Beach house - Flooring', plannedLabor: 74000, expenses: [paid('a', 61600, 'Labor'), paid('b', 33891.68, 'Materials')] },
    glass: { ...empty, slug: 'glass', name: 'Beach house - Windows', plannedLabor: 3120, expenses: [paid('c', 3120, 'Labor')] },
    gate: { ...empty, slug: 'gate', name: 'Beach house - Gate' },
    trip: { ...empty, slug: 'trip', name: 'Lisbon trip', expenses: [paid('d', 3150, 'Food')] },
  };
  const project = (slug: string, name: string, partOf: string | null) => ({ slug, name, partOf, role: 'owner', expenseCount: 0, total: 0 });
  await page.route('**/api/projects', (route) =>
    route.fulfill({
      json: {
        projects: [
          project('floor', 'Beach house - Flooring', 'house'),
          project('gate', 'Beach house - Gate', 'house'),
          project('glass', 'Beach house - Windows', 'house'),
          project('house', 'Beach house', null),
          project('trip', 'Lisbon trip', null),
        ],
      },
    }),
  );
  await page.route('**/api/data*', (route) =>
    route.fulfill({ json: stored[new URL(route.request().url()).searchParams.get('project') ?? ''] }),
  );

  await page.goto('/');
  const house = page.getByRole('link', { name: /^Beach house/ });
  await expect(house.getByText('12.400,00 outstanding')).toBeVisible();
  await expect(page.getByText('Flooring')).toHaveCount(0);
  await house.click();
  await expect(page.getByRole('link', { name: /^Windows/ }).getByText('Contract paid in full')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Gate/ }).getByText('Nothing yet')).toBeVisible();
  await page.getByRole('link', { name: /^Flooring/ }).click();
  await expect(page.getByRole('heading', { name: 'Flooring' })).toBeVisible();
  await page.getByRole('link', { name: '← Beach house' }).click();
  await expect(page.getByRole('button', { name: '+ New subcontract' })).toBeVisible();
});
