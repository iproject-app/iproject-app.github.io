import { test, expect, type Page, type TestInfo } from '@playwright/test';

/** The server is replaced by a small copy that keeps its state, so a test can
 *  add, settle, save and undo. All names and amounts are invented. */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="1000" font-family="sans-serif">
  <rect width="600" height="1000" fill="#fff"/>
  <text x="40" y="90" font-size="34">Pix receipt</text>
  <text x="40" y="170" font-size="56" font-weight="700">R$ 4.500,00</text>
  <text x="40" y="300" font-size="28">To: Marcos Pereira</text>
  <text x="40" y="360" font-size="28">From: Ana Souza</text>
</svg>`;
const projects = [
  { slug: 'flooring', name: 'Flooring', expenseCount: 41, total: 118420 },
  { slug: 'pool', name: 'Pool', expenseCount: 0, total: 0 },
];
type Item = Record<string, unknown> & { id: string; questions: { type: string }[] };

const receipt = (id: string, fields: object, over: object = {}): Item => ({
  id,
  status: 'waiting',
  originalName: `${id}.jpg`,
  isPdf: false,
  createdAt: '2026-12-31T12:00:00Z',
  projectSlug: 'flooring',
  transactionId: `E00000000202610161427TEST${id}`,
  questions: [],
  ...over,
  fields: {
    payee: 'Marcos Pereira', payer: 'Ana Souza', amount: 4500, date: '2026-10-16',
    currency: 'BRL', category: 'Labor', description: 'Weekly payment', kind: 'expense',
    ...fields,
  },
});

const seed = () => [
  receipt('dup', {}, {
    questions: [{
      type: 'duplicate', certain: true, reason: 'id',
      match: {
        id: 'e1', projectSlug: 'flooring', projectName: 'Flooring', inboxId: null, payee: 'Marcos Pereira',
        date: '2026-10-16', amount: 4500, currency: 'BRL', transactionId: 'E00000000202610161427TESTdup',
      },
    }],
  }),
  receipt('order', { payee: 'Loja Clima Bom', amount: 7350, category: 'Materials', description: '4 split air conditioners' }, {
    questions: [{ type: 'paid', documentType: 'order', itemsTotal: 8800 }],
  }),
  receipt('new', { payee: 'Rui Tavares', amount: 1900 }, {
    projectSlug: null, questions: [{ type: 'project' }],
  }),
  receipt('ok1', { payee: 'Construções Andrade', amount: 312, category: 'Materials', description: '5 bags of cement' }),
  receipt('ok2', { payee: 'Vidraçaria Boa Vista', amount: 1750 }),
];

async function serveInbox(page: Page, items: Item[]) {
  const gone = new Map<string, Item>();
  const saved: { id: string; projectSlug: string }[] = [];
  let added = 0;
  await page.route('**/api/projects', (r) => r.fulfill({ json: { projects } }));
  await page.route('**/api/inbox**', async (route) => {
    const request = route.request();
    const [, id, action] = new URL(request.url()).pathname.match(/inbox\/?([^/]*)\/?(.*)$/)!;
    if (request.method() === 'GET' && action === 'file') {
      return route.fulfill({ body: PICTURE, contentType: 'image/svg+xml' });
    }
    if (request.method() === 'GET') {
      const now = JSON.stringify({ items });
      items.forEach((item) => { if (item.status === 'reading') item.status = 'waiting'; });
      return route.fulfill({ body: now, contentType: 'application/json' });
    }
    const body = request.postDataJSON();
    if (!id) {
      const item = receipt(`added${++added}`, { payee: `Added ${added}`, amount: 100 }, {
        status: 'reading', originalName: body.originalName,
      });
      items.push(item);
      return route.fulfill({ status: 202, json: item });
    }
    const remove = (key: string) => {
      const index = items.findIndex((item) => item.id === key);
      gone.set(key, items[index]);
      items.splice(index, 1);
    };
    if (id === 'save') {
      for (const wanted of body.items) { saved.push(wanted); remove(wanted.id); }
      return route.fulfill({
        json: { results: body.items.map((i: { id: string }) => ({ id: i.id, saved: true })) },
      });
    }
    if (action === 'discard') { remove(id); return route.fulfill({ json: { id } }); }
    if (action === 'restore') {
      items.unshift(gone.get(id)!);
      return route.fulfill({ json: gone.get(id) });
    }
    const item = items.find((i) => i.id === id)!;
    Object.assign(item.fields as object, body.fields);
    if (body.projectSlug) item.projectSlug = body.projectSlug;
    item.questions = item.questions.filter(
      (q) => !(body.answers?.[q.type]) && !(q.type === 'project' && item.projectSlug),
    );
    return route.fulfill({ json: item });
  });
  return saved;
}

const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true });

const fitsScreen = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const width of [390, 1200]) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('receipts dropped on the projects page are read and wait in the inbox', async ({ page }, info) => {
      await serveInbox(page, []);
      await page.goto('/');
      await expect(page.getByRole('button', { name: /Drop receipts here/ })).toBeVisible();
      expect(await fitsScreen(page)).toBe(true);
      await shot(page, info, 'home');
      await page.locator('input[type=file]').setInputFiles(
        ['a.png', 'b.png', 'c.png'].map((name) => ({ name, mimeType: 'image/png', buffer: PNG })),
      );
      await expect(page).toHaveURL(/\/inbox$/);
      await expect(page.getByRole('region', { name: 'Ready' }).getByRole('listitem')).toHaveCount(3);
      await expect(page.getByLabel('3 receipts waiting')).toBeVisible();
    });

    test('ready receipts are saved together and the save can be undone', async ({ page }, info) => {
      const saved = await serveInbox(page, seed());
      await page.goto('/inbox');
      await expect(page.getByText('Already entered in Flooring on Oct 16')).toBeVisible();
      await expect(page.getByRole('region', { name: 'Needs a look' }).getByRole('listitem')).toHaveCount(3);
      expect(await fitsScreen(page)).toBe(true);
      await shot(page, info, 'inbox');
      await page.getByRole('button', { name: /Save 2 ready, R\$\s2\.062,00/ }).click();
      await expect(page.getByText('2 receipts saved')).toBeVisible();
      expect(saved).toEqual([
        { id: 'ok1', projectSlug: 'flooring' },
        { id: 'ok2', projectSlug: 'flooring' },
      ]);
      await expect(page.getByRole('region', { name: 'Ready' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Undo' }).click();
      await expect(page.getByRole('region', { name: 'Ready' }).getByRole('listitem')).toHaveCount(2);
    });

    test('each question is settled on the review page', async ({ page }, info) => {
      await serveInbox(page, seed());
      await page.goto('/inbox');
      await page.getByRole('link', { name: /Open receipt: Marcos Pereira/ }).click();
      const save = page.getByRole('button', { name: 'Save and open next' });
      await expect(page.getByText('You already entered this payment')).toBeVisible();
      await expect(save).toBeDisabled();
      // The buttons stay on screen on a phone, however tall the receipt is.
      if (width < 1024) await expect(save).toBeInViewport();
      await expect(page.getByRole('img', { name: /Receipt from Marcos/ })).toBeVisible();
      expect(await fitsScreen(page)).toBe(true);
      await shot(page, info, 'duplicate');
      await page.getByRole('button', { name: /Discard this copy/ }).click();

      await expect(page.getByText('Has this been paid?')).toBeVisible();
      await shot(page, info, 'order');
      await page.getByRole('button', { name: /Not yet, save it as a bill/ }).click();
      await expect(page.getByText('Ready to save')).toBeVisible();
      await save.click();

      await expect(page.getByText('Which project is this for?')).toBeVisible();
      await page.getByLabel('Which project is this for?').getByRole('combobox').selectOption('pool');
      await expect(save).toBeEnabled();
    });
  });
}

test('an edited amount is stored before the receipt is saved', async ({ page }) => {
  const items = seed();
  await serveInbox(page, items);
  const order: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST') order.push(new URL(r.url()).pathname);
  });
  await page.goto('/inbox/ok1');
  await page.getByLabel('Amount').fill('320.5');
  await page.getByRole('button', { name: 'Save and open next' }).click();
  await expect(page.getByText('Receipt saved')).toBeVisible();
  expect(order[0]).toBe('/api/inbox/ok1');
  expect(order.at(-1)).toBe('/api/inbox/save');
});

test('a server without an inbox shows the projects as before', async ({ page }) => {
  await page.route('**/api/projects', (r) => r.fulfill({ json: { projects } }));
  await page.route('**/api/inbox', (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Flooring' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Inbox' })).toHaveCount(0);
  await expect(page.getByText(/Drop receipts here/)).toHaveCount(0);
});
