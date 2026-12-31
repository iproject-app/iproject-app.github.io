import { test, expect } from '@playwright/test';

const fridays = ['2026-09-04', '2026-09-11', '2026-09-18', '2026-09-25', '2026-10-09', '2026-10-16'];
const expenses = [
  ...fridays.map((date, i) => ({
    id: `m${i}`, date, category: 'Labor', payer: 'Ana', payee: 'Marcos Pereira',
    description: 'Weekly payment', amount: 1000, currency: 'BRL', kind: 'expense',
  })),
  { id: 't1', date: '2026-09-07', category: 'Materials', payer: 'Ana', payee: 'Casa do Piso', description: 'Tiles', amount: 750, currency: 'BRL', kind: 'expense' },
];

for (const width of [390, 1200]) {
  test(`choosing a payee shows only their payments and the missed week at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/api/projects', (r) => r.fulfill({ json: { projects: [] } }));
    await page.route('**/api/data*', (r) =>
      r.fulfill({ json: { slug: 'back-wall', name: 'Back Wall', currency: 'BRL', customCategories: [], contacts: [], expenses, revision: 1 } }),
    );
    await page.goto('/projects/back-wall');
    await page.getByRole('button', { name: 'Paid to anyone' }).click();
    await page.getByLabel('Find a payee').fill('marcos');
    const list = await page.getByRole('list').filter({ hasText: '6 payments' }).boundingBox();
    expect(list!.x).toBeGreaterThanOrEqual(0);
    expect(list!.x + list!.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath('open.png') });
    await page.getByRole('button', { name: /Marcos Pereira/ }).first().click();

    const summary = page.getByRole('region', { name: 'Paid to Marcos Pereira' });
    await expect(summary.getByText(/6\.000,00/).first()).toBeVisible();
    await expect(summary.getByText('No payment the week of Oct 2')).toBeVisible();
    await expect(page.getByText('Tiles')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('selected.png') });
  });
}
