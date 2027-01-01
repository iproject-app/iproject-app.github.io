import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { InboxItem } from '../../src/lib/inboxItem';
import type { ProjectData } from '../../src/lib/types';

const mockShared = { now: [] as object[], clear: jest.fn() };
jest.mock('expo-sharing', () => ({
  shareAsync: jest.fn(),
  useIncomingShare: () => ({ resolvedSharedPayloads: mockShared.now, clearSharedPayloads: mockShared.clear, isResolving: false, refreshSharePayloads: jest.fn() }),
}));
jest.mock('../src/signin', () => ({ recall: async () => true, accessToken: async () => 'token', signIn: jest.fn(), signOut: jest.fn(), SignedOut: class extends Error {} }));
jest.mock('../src/files', () => ({ ...jest.requireActual('../src/files'), readForSending: async () => 'QUJD', keepCopy: async (file: object) => file }));
jest.mock('react-native-webview', () => ({ WebView: () => null }));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [null, jest.fn()] }));

import { App } from '../src/App';

configure({ asyncUtilTimeout: 8000 });

type Saved = ProjectData & { revision: number };
let projects: Record<string, Saved>;
let inbox: InboxItem[];
let calls: { path: string; body: unknown }[];
/** Runs before an answer, to play somebody else. */
let meanwhile: ((path: string, body: unknown) => number | void) | null;

const entry = { id: 'm7', date: '2026-12-11', category: 'Labor', payer: 'Ana Duarte', payee: 'Marcos Pereira', description: 'Weekly payment', amount: 4000, currency: 'BRL', kind: 'expense' as const };
const waiting = (id: string, more: Partial<InboxItem> = {}): InboxItem => ({
  id, status: 'waiting', originalName: `${id}.jpg`, isPdf: false, createdAt: '', projectSlug: 'flooring', transactionId: null, questions: [],
  fields: { payee: 'Casa Norte', payer: 'Ana Duarte', amount: 1240, date: '2026-12-11', currency: 'BRL', category: 'Materials', description: 'Floor tile', kind: 'expense' },
  ...more,
});

function answer(path: string, body: never): object {
  if (path === '/api/projects') return { projects: Object.values(projects).map((p) => ({ slug: p.slug, name: p.name, expenseCount: p.expenses.length, total: 0 })) };
  const slug = /project=(\w+)/.exec(path)?.[1];
  if (slug && body) {
    projects[slug] = { ...(body as Saved), revision: projects[slug].revision + 1 };
    return { revision: projects[slug].revision };
  }
  if (slug) return projects[slug];
  if (path === '/api/inbox' && body) {
    const item = waiting('new', { status: 'reading', projectSlug: null });
    inbox = [...inbox, item];
    return item;
  }
  if (path === '/api/inbox') return { items: inbox };
  const [, id, action] = /inbox\/(\w+)\/?(\w*)/.exec(path) ?? [];
  if (id === 'save') {
    const ids = (body as { items: { id: string }[] }).items.map((i) => i.id);
    inbox = inbox.filter((i) => !ids.includes(i.id));
    return { results: ids.map((saved) => ({ id: saved, saved: true })) };
  }
  if (action === 'discard') inbox = inbox.filter((i) => i.id !== id);
  else if (action === 'restore') inbox = [...inbox, waiting(id)];
  else inbox = inbox.map((i) => (i.id === id ? { ...i, ...(body as object), questions: [] } : i));
  return inbox.find((i) => i.id === id) ?? { id };
}

beforeEach(() => {
  projects = { flooring: { slug: 'flooring', name: 'Flooring', currency: 'BRL', customCategories: [], contacts: [], plannedLabor: 48000, expenses: [entry], revision: 1 } };
  inbox = [];
  calls = [];
  meanwhile = null;
  mockShared.now = [];
  mockShared.clear.mockReset().mockImplementation(() => (mockShared.now = []));
  global.fetch = jest.fn(async (url: string, init: { body?: string; headers: Record<string, string> }) => {
    const path = url.replace('https://api.iproject.app', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    expect(init.headers.Authorization).toBe('Bearer token');
    calls.push({ path, body });
    const status = meanwhile?.(path, body) ?? 200;
    return { ok: status === 200, status, json: async () => (status === 200 ? answer(path, body as never) : {}) };
  }) as never;
});

const press = async (name: string | RegExp) => {
  const found = await screen.findAllByRole('button', { name });
  await fireEvent.press(found[found.length - 1]);
};
const posts = (part: string) => calls.filter((c) => c.path.includes(part) && c.body !== undefined);

async function openEntry() {
  await render(<App />);
  await press(/^Flooring/);
  await press(/^Marcos Pereira, R\$ 4.000/);
}

test('a payment opens with what it was for, how much, and the contract', async () => {
  await openEntry();
  expect(await screen.findByText('Weekly payment, for Flooring.')).toBeTruthy();
  expect(screen.getByLabelText('To go: R$ 44.000')).toBeTruthy();
  expect(screen.getByText('There is no photo of it.')).toBeTruthy();
});

test.each([['2020-01-03', /Next was due on Friday, January 17\./], ['2090-01-06', /Next on Friday, January 20\./]])('the contract that starts on %s says when the next payment is due', async (start, says) => {
  projects.flooring = { ...projects.flooring, contractStartDate: start, contractWeeks: 12 };
  await openEntry();
  await press('The contract');
  expect(await screen.findByText(says)).toBeTruthy();
});

test('a paid bill says when it was paid, not when the bill was made', async () => {
  const bill = { ...entry, id: 'b1', payee: 'Pedra Clara', category: 'Materials', description: 'Stone', amount: 2860, kind: 'bill' as const, date: '2026-12-09' };
  projects.flooring = { ...projects.flooring, expenses: [bill, { ...bill, id: 'p1', kind: 'expense', linkedTo: 'b1', date: '2026-12-20', description: 'Paid the stone' }] };
  await render(<App />);
  await press(/^Flooring/);
  await press(/^Pedra Clara, R\$ 2.860, Stone,/);
  expect(await screen.findByText(/on December 20, 2026/)).toBeTruthy();
});

test('a change goes on top of what somebody else saved first', async () => {
  await openEntry();
  meanwhile = (path, body) => {
    if (!body || !path.startsWith('/api/data')) return;
    if ((body as Saved).revision === projects.flooring.revision && projects.flooring.revision > 1) return;
    projects.flooring = { ...projects.flooring, revision: 2, expenses: [entry, { ...entry, id: 'theirs', date: '2026-12-18' }] };
    return 409;
  };
  await press('Edit');
  await fireEvent.changeText(await screen.findByLabelText('Amount, R$'), '4.100,50');
  await press('Save');
  await waitFor(() => expect(projects.flooring.expenses).toHaveLength(2));
  expect(projects.flooring.expenses.map((e) => [e.id, e.amount])).toEqual([['m7', 4100.5], ['theirs', 4000]]);
});

test('a save that fails says so and keeps what was typed', async () => {
  await openEntry();
  meanwhile = (path, body) => (body && path.startsWith('/api/data') ? 500 : undefined);
  await press('Edit');
  await fireEvent.changeText(await screen.findByLabelText('Paid to'), 'Marcos P.');
  await press('Save');
  expect(await screen.findByText(/^Not saved/)).toBeTruthy();
  expect(screen.getByDisplayValue('Marcos P.')).toBeTruthy();
});

test('deleting asks again first', async () => {
  await openEntry();
  await press('Edit');
  await press('Delete this entry');
  expect(projects.flooring.expenses).toHaveLength(1);
  await press('Yes, delete it');
  await waitFor(() => expect(projects.flooring.expenses).toHaveLength(0));
});

test('the ready receipts are saved together, and Undo brings them back', async () => {
  inbox = [waiting('a'), waiting('b'), waiting('c', { projectSlug: null, questions: [{ type: 'project' }] })];
  await render(<App />);
  await fireEvent.press(await screen.findByText('Inbox 3'));
  expect(screen.getByText('Which project?')).toBeTruthy();
  await press('Save 2 ready, R$ 2.480');
  await waitFor(() => expect(posts('/inbox/save')[0].body).toEqual({ items: [{ id: 'a', projectSlug: 'flooring' }, { id: 'b', projectSlug: 'flooring' }] }));
  expect(await screen.findByText('Saved 2')).toBeTruthy();
  await press('Undo');
  await waitFor(() => expect(posts('/restore').map((c) => c.path)).toEqual(['/api/inbox/b/restore', '/api/inbox/a/restore']));
});

test('a receipt with a question cannot be saved until it is answered', async () => {
  inbox = [waiting('c', { projectSlug: null, questions: [{ type: 'project' }] })];
  await render(<App />);
  await fireEvent.press(await screen.findByText('Inbox 1'));
  await press(/^Casa Norte/);
  expect(await screen.findByRole('button', { name: 'Save', disabled: true })).toBeTruthy();
  await press('Flooring');
  expect(await screen.findByRole('button', { name: 'Save to Flooring' })).toBeTruthy();
});

test('what WhatsApp shares goes to the project that was picked, once it is read', async () => {
  mockShared.now = [{ contentUri: 'file:///one.jpg', contentType: 'image', contentMimeType: 'image/jpeg', originalName: 'one.jpg' }];
  await render(<App />);
  expect(await screen.findByText('Which project is it for?')).toBeTruthy();
  await press('Flooring');
  await press('Add to inbox');
  await waitFor(() => expect(posts('/api/inbox')[0].body).toEqual({ originalName: 'one.jpg', contentBase64: 'QUJD' }));
  expect(mockShared.clear).toHaveBeenCalled();
  expect(posts('/api/inbox/new')).toHaveLength(0);
  inbox = [waiting('new', { projectSlug: null, questions: [{ type: 'project' }] })];
  await waitFor(() => expect(posts('/api/inbox/new')[0]?.body).toEqual({ projectSlug: 'flooring' }));
});

test('one dropped request does not say that there is no connection', async () => {
  const dropped = new Set<string>();
  meanwhile = (path) => {
    if (dropped.has(path)) return;
    dropped.add(path);
    throw new TypeError('Network request failed');
  };
  await render(<App />);
  expect(await screen.findByRole('button', { name: /^Flooring/ })).toBeTruthy();
  await waitFor(() => expect(calls.filter((c) => c.path === '/api/inbox')).toHaveLength(2));
  expect(screen.queryByText(/No connection/)).toBeNull();
});

test('the message about the connection goes away when the server answers again', async () => {
  let down = true;
  meanwhile = (path) => {
    if (down && path === '/api/inbox') throw new TypeError('Network request failed');
  };
  await render(<App />);
  expect(await screen.findByText(/No connection/)).toBeTruthy();
  down = false;
  await waitFor(() => expect(screen.queryByText(/No connection/)).toBeNull());
}, 15_000);

test('a change is never sent twice by itself', async () => {
  await openEntry();
  meanwhile = (path, body) => {
    if (body && path.startsWith('/api/data')) throw new TypeError('Network request failed');
  };
  await press('Edit');
  await fireEvent.changeText(await screen.findByLabelText('Amount, R$'), '4.100,50');
  await press('Save');
  await waitFor(() => expect(posts('/api/data')).toHaveLength(1));
  expect(projects.flooring.expenses[0].amount).toBe(4000);
});

test('a receipt that is not sent stays in the list and can be sent again', async () => {
  mockShared.now = [{ contentUri: 'file:///one.jpg', contentType: 'image', contentMimeType: 'image/jpeg', originalName: 'one.jpg' }];
  meanwhile = (path, body) => (path === '/api/inbox' && body ? 500 : undefined);
  await render(<App />);
  await press('Add to inbox');
  expect(await screen.findByText('Not sent. Tap to try again')).toBeTruthy();
  meanwhile = null;
  await press(/^one.jpg, Not sent/);
  expect(await screen.findByText('Reading 1')).toBeTruthy();
});
