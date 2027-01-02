import { test, expect } from '@playwright/test';

test('an entry moves to another project and opens there', async ({ page }) => {
  const entry = {
    id: 'one', date: '2026-07-11', category: 'Labor', payer: 'Ana', payee: 'Antonio Reis',
    description: 'Wiring', amount: 1000, currency: 'BRL', kind: 'expense',
  };
  const empty = { currency: 'BRL', customCategories: [], contacts: [] };
  const stored: Record<string, { expenses: unknown[] }> = {
    flooring: { ...empty, slug: 'flooring', name: 'Flooring', plannedLabor: 40000, revision: 7, expenses: [entry] } as never,
    electrical: { ...empty, slug: 'electrical', name: 'Electrical', revision: 3, expenses: [] } as never,
  };
  await page.route('**/api/projects', (route) =>
    route.fulfill({
      json: {
        projects: [
          { slug: 'flooring', name: 'Flooring', expenseCount: 1, total: 1000, role: 'owner' },
          { slug: 'electrical', name: 'Electrical', expenseCount: 0, total: 0, role: 'owner' },
        ],
      },
    }),
  );
  await page.route('**/api/data*', (route) =>
    route.fulfill({ json: stored[new URL(route.request().url()).searchParams.get('project') ?? ''] }),
  );
  await page.route('**/api/projects/flooring/entries/one/move', (route) => {
    expect(route.request().postDataJSON()).toEqual({ to: 'electrical', revision: 7 });
    stored.electrical.expenses = [entry];
    stored.flooring.expenses = [];
    return route.fulfill({ json: { ok: true, to: 'electrical', moved: ['one'], revision: 8, toRevision: 4 } });
  });

  await page.goto('/projects/flooring');
  await page.getByRole('table').getByText('→ Antonio Reis').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByLabel('Project').selectOption('Electrical');
  await expect(dialog.getByText('This payment stops counting toward the contract in Flooring.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save and move' }).click();

  await expect(page).toHaveURL(/\/projects\/electrical$/);
  await expect(page.getByRole('heading', { name: 'Electrical' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Details' })).toBeVisible();
  await expect(dialog.getByText('Antonio Reis')).toBeVisible();

  // Closing it leaves the project open, and going back shows an empty one.
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await expect(dialog).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/projects\/flooring$/);
  await expect(page.getByText('No entries yet.')).toBeVisible();
});
