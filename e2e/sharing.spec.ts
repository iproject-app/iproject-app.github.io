import { expect, test, type Page } from '@playwright/test';

const entry = { id: 'e1', date: '2026-12-11', category: 'Labor', payer: 'Joana Duarte', payee: 'Marcos Pereira', description: 'Weekly payment', amount: 4000, currency: 'BRL', kind: 'expense' };
const project = (slug: string, name: string, role: string, partOf: string | null = null) => ({ slug, name, role, partOf, expenseCount: 1, total: 4000 });

async function server(page: Page, projects: ReturnType<typeof project>[], people: object | null) {
  const sent: { path: string; body: unknown }[] = [];
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const body = route.request().postDataJSON() as { entryId?: string; state?: string; note?: string } | null;
    if (body) sent.push({ path, body });
    if (path === '/api/projects') return route.fulfill({ json: { projects } });
    if (path === '/api/people') return people ? route.fulfill({ json: people }) : route.fulfill({ status: 403, json: {} });
    if (path === '/api/invites') return route.fulfill({ json: { id: 'l2', url: 'https://iproject.app/join/abc' } });
    if (path === '/api/invites/accept') return route.fulfill({ json: { projects: [{ slug: 'flooring', name: 'Flooring', role: 'reviewer' }] } });
    if (path === '/api/inbox') return route.fulfill({ json: { items: [], questions: [] } });
    if (path.endsWith('/reviews')) return route.fulfill({ json: { entryId: body?.entryId, state: body?.state, note: body?.note ?? '', at: '2026-12-13T10:00:00Z', by: { id: 'me', name: 'Marcos' }, mine: true } });
    const slug = url.searchParams.get('project');
    return route.fulfill({ json: { slug, name: projects.find((p) => p.slug === slug)?.name, currency: 'BRL', customCategories: [], contacts: [], expenses: [entry], reviews: [], revision: 1 } });
  });
  return sent;
}

test('the owner shares a house with its subcontracts and gets a link', async ({ page }) => {
  const sent = await server(
    page,
    [project('house', 'Beach house', 'owner'), project('flooring', 'Beach house - Flooring', 'owner', 'house'), project('trip', 'Lisbon trip', 'owner')],
    { people: [], links: [] },
  );
  await page.goto('/');
  await page.getByRole('link', { name: 'People' }).click();
  await page.getByRole('button', { name: 'Share with someone' }).click();
  await page.getByLabel('Who').fill('Ana Duarte');
  await page.getByRole('checkbox', { name: 'Beach house', exact: true }).check();
  await expect(page.getByRole('checkbox', { name: 'Beach house - Flooring' })).toBeChecked();
  await page.getByRole('button', { name: 'Make the link' }).click();
  await expect(page.getByLabel('Link', { exact: true })).toHaveValue('https://iproject.app/join/abc');
  expect(sent).toEqual([{ path: '/api/invites', body: { name: 'Ana Duarte', role: 'member', projects: ['house'] } }]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a reviewer opens the link, looks at an entry and asks about it', async ({ page }) => {
  const sent = await server(page, [project('flooring', 'Flooring', 'reviewer')], null);
  await page.goto('/join/abc');
  await page.getByRole('button', { name: 'Open the projects' }).click();
  await page.getByRole('link', { name: 'See the projects' }).click();
  await page.getByRole('link', { name: /Flooring/ }).click();
  await page.getByRole('button', { name: /Marcos Pereira/ }).click();
  await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await page.getByRole('button', { name: 'A question' }).click();
  await page.getByLabel('What is your question?').fill('This one was 4.500.');
  await page.getByRole('button', { name: 'Send the question' }).click();
  await expect(page.getByText('You asked')).toBeVisible();
  expect(sent.at(-1)).toEqual({ path: '/api/projects/flooring/reviews', body: { entryId: 'e1', state: 'question', note: 'This one was 4.500.' } });
});
