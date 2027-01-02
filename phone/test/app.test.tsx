import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { InboxItem } from '../../src/lib/inboxItem';
import type { ProjectData } from '../../src/lib/types';

const mockShared = { now: [] as object[], clear: jest.fn() };
const mockKept = new Map<string, string>();
const mockSign = { inside: true };
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockKept.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockKept.set(key, value),
}));
jest.mock('expo-sharing', () => ({
  shareAsync: jest.fn(),
  useIncomingShare: () => ({ resolvedSharedPayloads: mockShared.now, clearSharedPayloads: mockShared.clear, isResolving: false, refreshSharePayloads: jest.fn() }),
}));
jest.mock('../src/signin', () => ({ recall: async () => mockSign.inside, accessToken: async () => 'token', signIn: jest.fn(), signOut: jest.fn(async () => undefined), who: async () => ({ name: 'Ana Prado', email: 'ana@example.com' }), SignedOut: class extends Error {} }));
jest.mock('../src/files', () => ({ ...jest.requireActual('../src/files'), readForSending: async () => 'QUJD', keepCopy: async (file: object) => file }));
jest.mock('react-native-webview', () => ({ WebView: () => null }));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.spyOn(jest.requireActual<typeof import('react-native')>('react-native').Share, 'share');
jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [null, jest.fn()] }));

import { Linking, Share } from 'react-native';
import { App } from '../src/App';
import { joinToken } from '../src/join';
import { signIn, signOut } from '../src/signin';

configure({ asyncUtilTimeout: 8000 });

type Saved = ProjectData & { revision: number; partOf?: string | null };
let projects: Record<string, Saved>;
let inbox: InboxItem[];
let calls: { path: string; body: unknown }[];
/** Runs before an answer, to play somebody else. */
let meanwhile: ((path: string, body: unknown) => number | void) | null;
/** What a refusal says. */
let refusal: object;

const entry = { id: 'm7', date: '2026-12-11', category: 'Labor', payer: 'Ana Duarte', payee: 'Marcos Pereira', description: 'Weekly payment', amount: 4000, currency: 'BRL', kind: 'expense' as const };
const waiting = (id: string, more: Partial<InboxItem> = {}): InboxItem => ({
  id, status: 'waiting', originalName: `${id}.jpg`, isPdf: false, createdAt: '', projectSlug: 'flooring', transactionId: null, questions: [],
  fields: { payee: 'Casa Norte', payer: 'Ana Duarte', amount: 1240, date: '2026-12-11', currency: 'BRL', category: 'Materials', description: 'Floor tile', kind: 'expense' },
  ...more,
});

function make(name: string) {
  const slug = name.toLowerCase().replace(/\W+/g, '-');
  projects[slug] = { slug, name, currency: 'BRL', customCategories: [], contacts: [], expenses: [], revision: 1 };
  return { slug, name };
}

function answer(path: string, body: never): object {
  if (path === '/api/projects' && body) {
    const { name, partOf } = body as { name: string; partOf?: string };
    const made = make(name);
    if (partOf) projects[made.slug].partOf = partOf;
    return made;
  }
  if (path === '/api/projects') return { projects: Object.values(projects).map((p) => ({ slug: p.slug, name: p.name, expenseCount: p.expenses.length, total: 0, role: 'owner', ...('partOf' in p ? { partOf: p.partOf } : {}) })) };
  const [, one, action_] = /projects\/([\w-]+)\/([\w-]+)/.exec(path) ?? [];
  if (action_ === 'rename') {
    projects[one] = { ...projects[one], name: (body as { name: string }).name, revision: projects[one].revision + 1 };
    return { slug: one, name: projects[one].name, revision: projects[one].revision };
  }
  if (action_ === 'part-of') {
    const { to } = body as { to: string | null };
    projects[one] = { ...projects[one], partOf: to };
    return { ok: true, partOf: to };
  }
  if (action_ === 'delete') {
    delete projects[one];
    return { slug: one };
  }
  if (action_ === 'entries') {
    const [, id] = /entries\/(\w+)\/move$/.exec(path) ?? [];
    const { to } = body as { to: string };
    const goes = projects[one].expenses.filter((e) => e.id === id || e.linkedTo === id);
    if (goes.length) {
      projects[one] = { ...projects[one], expenses: projects[one].expenses.filter((e) => !goes.includes(e)), revision: projects[one].revision + 1 };
      projects[to] = { ...projects[to], expenses: [...projects[to].expenses, ...goes], revision: projects[to].revision + 1 };
    }
    return { ok: true, to, moved: goes.map((e) => e.id), revision: projects[one].revision, toRevision: projects[to].revision };
  }
  const slug = /project=([\w-]+)/.exec(path)?.[1];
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
  mockKept.clear();
  mockSign.inside = true;
  meanwhile = null;
  refusal = {};
  mockShared.now = [];
  mockShared.clear.mockReset().mockImplementation(() => (mockShared.now = []));
  global.fetch = jest.fn(async (url: string, init: { body?: string; headers: Record<string, string> }) => {
    const path = url.replace('https://api.iproject.app', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    expect(init.headers.Authorization).toBe('Bearer token');
    calls.push({ path, body });
    const status = meanwhile?.(path, body) ?? 200;
    return { ok: status === 200, status, json: async () => (status === 200 ? answer(path, body as never) : refusal) };
  }) as never;
});

const press = async (name: string | RegExp) => {
  const found = await screen.findAllByRole('button', { name });
  await fireEvent.press(found[found.length - 1]);
};
/** Opens the list of projects and picks one. */
const pick = async (name: string) => {
  await press(/^Project, /);
  await press(name);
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
  await pick('Flooring');
  expect(await screen.findByRole('button', { name: 'Save to Flooring' })).toBeTruthy();
});

test('what WhatsApp shares goes to the project that was picked, once it is read', async () => {
  mockShared.now = [{ contentUri: 'file:///one.jpg', contentType: 'image', contentMimeType: 'image/jpeg', originalName: 'one.jpg' }];
  await render(<App />);
  expect(await screen.findByText('Which project is it for?')).toBeTruthy();
  await pick('Flooring');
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

const named = (name: string) => Object.values(projects).filter((p) => p.name === name);

test('a new project opens as soon as it is made', async () => {
  await render(<App />);
  await press('New');
  await fireEvent.changeText(await screen.findByLabelText('Name'), ' Garden wall ');
  await press('Create');
  expect(await screen.findByText('Nothing here yet.')).toBeTruthy();
  expect(screen.getByText('Start here')).toBeTruthy();
  expect(posts('/api/projects').map((c) => c.body)).toEqual([{ name: 'Garden wall' }]);
});

test('a project whose answer is lost is not made a second time', async () => {
  await render(<App />);
  await press('New');
  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Garden wall');
  meanwhile = (path, body) => {
    if (path !== '/api/projects' || !body) return;
    make('Garden wall');
    throw new TypeError('Network request failed');
  };
  await press('Create');
  expect(await screen.findByText('Nothing here yet.')).toBeTruthy();
  expect(posts('/api/projects')).toHaveLength(1);
});

test('a project that is not made says so and keeps its name', async () => {
  await render(<App />);
  await press('New');
  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Flooring');
  expect(screen.getByText('You have another project with this name.')).toBeTruthy();
  meanwhile = (path, body) => (path === '/api/projects' && body ? 500 : undefined);
  await press('Create');
  expect(await screen.findByText(/^That did not work/)).toBeTruthy();
  expect(screen.getByDisplayValue('Flooring')).toBeTruthy();
});

test('what WhatsApp shares can go to a project that does not exist yet', async () => {
  mockShared.now = [{ contentUri: 'file:///one.jpg', contentType: 'image', contentMimeType: 'image/jpeg', originalName: 'one.jpg' }];
  await render(<App />);
  await pick('New project');
  await fireEvent.changeText(await screen.findByLabelText('Name of the new project'), 'Garden wall');
  await press('Create');
  expect(await screen.findByRole('button', { name: 'Project, Garden wall' })).toBeTruthy();
  await press('Add to inbox');
  await waitFor(() => expect(posts('/api/inbox')).toHaveLength(1));
  expect(named('Garden wall')).toHaveLength(1);
  inbox = [waiting('new', { projectSlug: null, questions: [{ type: 'project' }] })];
  await waitFor(() => expect(posts('/api/inbox/new')[0]?.body).toEqual({ projectSlug: 'garden-wall' }));
});

test('a receipt in the inbox can go to a project that does not exist yet', async () => {
  inbox = [waiting('c', { projectSlug: null, questions: [{ type: 'project' }] })];
  await render(<App />);
  await fireEvent.press(await screen.findByText('Inbox 1'));
  await press(/^Casa Norte/);
  await pick('New project');
  await fireEvent.changeText(await screen.findByLabelText('Name of the new project'), 'Garden wall');
  await press('Create');
  expect(await screen.findByRole('button', { name: 'Save to Garden wall' })).toBeTruthy();
});

const details = async () => {
  await render(<App />);
  await press(/^Flooring/);
  await press('Details');
};

test('a new name goes on top of what somebody else saved first, and a later save keeps it', async () => {
  await details();
  await press(/^Name, Flooring/);
  await fireEvent.changeText(await screen.findByLabelText('Name of the project'), 'Ground floor');
  let first = true;
  meanwhile = (path) => {
    if (!first || !path.endsWith('/rename')) return;
    first = false;
    projects.flooring = { ...projects.flooring, revision: 7, expenses: [entry, { ...entry, id: 'theirs' }] };
    return 409;
  };
  await press('Save');
  await waitFor(() => expect(projects.flooring.name).toBe('Ground floor'));
  expect(posts('/rename').map((c) => (c.body as { revision: number }).revision)).toEqual([1, 7]);
  expect(projects.flooring.expenses).toHaveLength(2);
  expect((await screen.findAllByText('Ground floor')).length).toBeGreaterThan(0);
});

test('deleting a project says what goes with it, and closes it', async () => {
  await details();
  await press(/^Delete project/);
  expect(await screen.findByText(/^1 entry and 1 contract go with it\./)).toBeTruthy();
  expect(projects.flooring).toBeTruthy();
  await press('Delete');
  expect(await screen.findByText('Deleted Flooring')).toBeTruthy();
  expect(projects.flooring).toBeUndefined();
  expect(await screen.findByText(/^No projects yet/)).toBeTruthy();
  expect(screen.queryByText(/No connection/)).toBeNull();
});

test('only an owner can rename or delete a project', async () => {
  const plain = global.fetch as unknown as (url: string, init: object) => Promise<{ json: () => Promise<{ projects?: object[] }> }>;
  global.fetch = jest.fn(async (url: string, init: object) => {
    const response = await plain(url, init);
    return { ...response, json: async () => {
      const body = await response.json();
      return url.endsWith('/api/projects') ? { projects: body.projects?.map((p) => ({ ...p, role: 'member' })) } : body;
    } };
  }) as never;
  await details();
  expect(await screen.findByText('Where it went')).toBeTruthy();
  expect(screen.queryByText('This project')).toBeNull();
});

test('a project that somebody else deleted closes, and is not a lost connection', async () => {
  projects.pool = { ...projects.flooring, slug: 'pool', name: 'Pool' };
  await render(<App />);
  await screen.findByRole('button', { name: /^Flooring/ });
  delete projects.flooring;
  meanwhile = (path) => (path.includes('project=flooring') ? 404 : undefined);
  await press(/^Flooring/);
  await waitFor(() => expect(screen.queryByText('Flooring')).toBeNull());
  expect(await screen.findByRole('button', { name: /^Pool/ })).toBeTruthy();
  expect(screen.queryByText(/No connection/)).toBeNull();
});

test('the color that is picked is kept for the next time', async () => {
  const first = await render(<App />);
  await press('You, people, color and sign out');
  expect(await screen.findByText('ana@example.com')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Blue' }));
  expect(screen.getByRole('radio', { name: 'Blue', checked: true })).toBeTruthy();
  await first.unmount();
  await render(<App />);
  await press('You, people, color and sign out');
  expect(await screen.findByRole('radio', { name: 'Blue', checked: true })).toBeTruthy();
});

async function editEntry() {
  make('Electrical');
  await openEntry();
  await press('Edit');
  await screen.findByText('Project');
}
const ids = (slug: string) => projects[slug].expenses.map((e) => e.id);

test('an entry moves to another project and opens there', async () => {
  await editEntry();
  expect(screen.queryByText(/stops counting/)).toBeNull();
  await pick('Electrical');
  expect(await screen.findByText('This payment stops counting toward the contract in Flooring.')).toBeTruthy();
  await press('Save and move');
  expect(await screen.findByText('Weekly payment, for Electrical.')).toBeTruthy();
  // VoiceOver reads only the open card, and that names the project itself.
  expect(await screen.findByText('Moved to Electrical', { includeHiddenElements: true })).toBeTruthy();
  expect([ids('flooring'), ids('electrical')]).toEqual([[], ['m7']]);
  expect(posts('/move').map((c) => c.body)).toEqual([{ to: 'electrical', revision: 1 }]);
  expect(posts('/api/data')).toHaveLength(0);
});

test('other changes are saved before an entry moves, also to a new project', async () => {
  await editEntry();
  await fireEvent.changeText(screen.getByLabelText('Amount, R$'), '4.100');
  await pick('New project');
  await fireEvent.changeText(await screen.findByLabelText('Name of the new project'), 'Well');
  await press('Create');
  await press('Save and move');
  expect(await screen.findByText('Weekly payment, for Well.')).toBeTruthy();
  expect(projects.well.expenses).toEqual([{ ...entry, amount: 4100 }]);
  expect(posts('/move').map((c) => c.body)).toEqual([{ to: 'well', revision: 2 }]);
});

test('a bill says that its payments go with it', async () => {
  const bill = { ...entry, id: 'b1', payee: 'Pedra Clara', category: 'Materials', description: 'Stone', amount: 2860, kind: 'bill' as const };
  projects.flooring = { ...projects.flooring, expenses: [bill, { ...bill, id: 'p1', kind: 'expense', linkedTo: 'b1', description: 'First half', amount: 1430 }] };
  make('Electrical');
  await render(<App />);
  await press(/^Flooring/);
  await press(/^Pedra Clara, R\$ 2.860, Stone,/);
  await press('Edit');
  await pick('Electrical');
  expect(await screen.findByText('Its payment goes with it.')).toBeTruthy();
  await press('Save and move');
  await waitFor(() => expect(ids('electrical')).toEqual(['b1', 'p1']));
});

test('a payment of a bill says which bill it stops paying', async () => {
  const bill = { ...entry, id: 'b1', payee: 'Pedra Clara', amount: 9000, kind: 'bill' as const };
  projects.flooring = { ...projects.flooring, expenses: [bill, { ...entry, linkedTo: 'b1' }] };
  await editEntry();
  await pick('Electrical');
  expect(await screen.findByText('This payment stops counting toward the bill from Pedra Clara in Flooring.')).toBeTruthy();
});

test.each([
  [409, { error: 'divided', payment: 'm7' }, 'Not moved. The payment of R$ 4.000 on December 11, 2026 also pays something else. Change that payment first.'],
  [409, { error: 'receipt missing' }, 'Not moved. Its receipt could not be moved.'],
  [403, { error: 'forbidden' }, 'Not moved. You can only look at one of the two projects.'],
  [500, {}, 'Not moved. Check your connection and try again.'],
])('a move that is refused with %s %j says why, and the entry stays', async (status, body, says) => {
  await editEntry();
  refusal = body;
  meanwhile = (path) => (path.endsWith('/move') ? status : undefined);
  await pick('Electrical');
  await press('Save and move');
  expect(await screen.findByText(says)).toBeTruthy();
  expect(ids('flooring')).toEqual(['m7']);
  expect(posts('/move')).toHaveLength(1);
});

test('a change that was saved before the move failed is not called lost', async () => {
  await editEntry();
  meanwhile = (path) => (path.endsWith('/move') ? 500 : undefined);
  await fireEvent.changeText(screen.getByLabelText('Amount, R$'), '4.100');
  await pick('Electrical');
  await press('Save and move');
  expect(await screen.findByText('Saved, but not moved. Check your connection and try again.')).toBeTruthy();
  expect(projects.flooring.expenses[0].amount).toBe(4100);
  meanwhile = null;
  await press('Save and move');
  expect(await screen.findByText('Weekly payment, for Electrical.')).toBeTruthy();
});

test('a move whose answer is lost is asked again and ends in one entry', async () => {
  await editEntry();
  const plain = global.fetch;
  let lost = false;
  global.fetch = jest.fn(async (url: string, init: never) => {
    const response = await plain(url, init);
    if (!url.endsWith('/move') || lost) return response;
    lost = true;
    await response.json();
    throw new TypeError('Network request failed');
  }) as never;
  await pick('Electrical');
  await press('Save and move');
  expect(await screen.findByText('Weekly payment, for Electrical.')).toBeTruthy();
  expect([ids('flooring'), ids('electrical')]).toEqual([[], ['m7']]);
});

test('a move starts again from what somebody else saved first', async () => {
  await editEntry();
  refusal = { error: 'revision conflict', revision: 2 };
  meanwhile = (path, body) => {
    if (!path.endsWith('/move') || (body as { revision: number }).revision === 2) return;
    projects.flooring = { ...projects.flooring, revision: 2, expenses: [entry, { ...entry, id: 'theirs' }] };
    return 409;
  };
  await pick('Electrical');
  await press('Save and move');
  expect(await screen.findByText('Weekly payment, for Electrical.')).toBeTruthy();
  expect([ids('flooring'), ids('electrical')]).toEqual([['theirs'], ['m7']]);
});

test('a long list of projects is in the order of the names and finds one without its accent', async () => {
  for (const n of [8, 3, 5, 1, 7, 2, 6, 4]) make(`Project ${n}`);
  projects.agua = { ...projects.flooring, slug: 'agua', name: 'Água', expenses: [] };
  await openEntry();
  await press('Edit');
  await press('Project, Flooring');
  const names = (await screen.findAllByText(/^(Água|Flooring|Project \d)$/)).map((t) => String(t.props.children));
  expect(names.slice(-10)).toEqual(['Água', 'Flooring', ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `Project ${n}`)]);
  expect(screen.getByRole('button', { name: 'Flooring', selected: true })).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Search the projects'), 'agu');
  expect(screen.queryByText('Project 1')).toBeNull();
  await press('Água');
  expect(await screen.findByRole('button', { name: 'Project, Água' })).toBeTruthy();
});

test('a search that finds no project makes one with that name', async () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) make(`Project ${n}`);
  await openEntry();
  await press('Edit');
  await press('Project, Flooring');
  await fireEvent.changeText(await screen.findByLabelText('Search the projects'), 'Pergola');
  expect(await screen.findByText('No project has that name.')).toBeTruthy();
  await press('New project “Pergola”');
  expect(await screen.findByDisplayValue('Pergola')).toBeTruthy();
  await press('Create');
  expect(await screen.findByRole('button', { name: 'Project, Pergola' })).toBeTruthy();
  expect(named('Pergola')).toHaveLength(1);
});

test('a short list has no search, and closing it changes nothing', async () => {
  await editEntry();
  await press('Project, Flooring');
  expect(await screen.findByText('Which project?')).toBeTruthy();
  expect(screen.queryByLabelText('Search the projects')).toBeNull();
  await press('Close');
  await waitFor(() => expect(screen.queryByText('Which project?')).toBeNull());
  expect(await screen.findByRole('button', { name: 'Project, Flooring' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
});

test('a project that the person may only look at is not in the list', async () => {
  make('Roof');
  const plain = global.fetch as unknown as (url: string, init: object) => Promise<{ json: () => Promise<{ projects?: { slug: string }[] }> }>;
  global.fetch = jest.fn(async (url: string, init: object) => {
    const response = await plain(url, init);
    return { ...response, json: async () => {
      const body = await response.json();
      return url.endsWith('/api/projects') ? { projects: body.projects?.map((p) => ({ ...p, role: p.slug === 'roof' ? 'reviewer' : 'owner' })) } : body;
    } };
  }) as never;
  await editEntry();
  await press('Project, Flooring');
  expect(await screen.findByRole('button', { name: 'Electrical' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Roof' })).toBeNull();
});

/** A house with two subcontracts, and a trip that is not part of it. */
function house() {
  const paid = (id: string, amount: number, category: string, date = '2026-10-02') => ({ ...entry, id, amount, category, date });
  const add = (name: string, partOf: string | null, more: Partial<Saved> = {}) => {
    const { slug } = make(name);
    projects[slug] = { ...projects[slug], partOf, ...more };
  };
  projects = {};
  add('Beach house', null);
  add('Beach house - Flooring', 'beach-house', { expenses: [paid('a', 1000, 'Labor'), paid('b', 400.4, 'Materials')], plannedLabor: 3000 });
  add('Beach house - Roof', 'beach-house', { expenses: [paid('c', 500, 'Labor')], plannedLabor: 500 });
  add('Beach house - Gate', 'beach-house');
  add('Lisbon trip', null, { expenses: [paid('d', 90, 'Food', '2026-05-22')] });
}

test('the list has one line for a project with its subcontracts, and no total of everything', async () => {
  house();
  await render(<App />);
  expect(await screen.findByRole('button', { name: 'Beach house, R$ 1.900,40, Labor 1.500   Materials 400, R$ 2.000 outstanding' })).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Lisbon trip, R\$ 90, Last paid May 22/ })).toBeTruthy();
  expect(screen.queryByText(/Flooring/)).toBeNull();
  expect(screen.queryByText('Paid')).toBeNull();
});

test('a project shows its totals and each subcontract, and the way back goes through it', async () => {
  house();
  projects['beach-house'].expenses = [{ ...entry, id: 'z', amount: 10, category: 'Tax' }];
  await render(<App />);
  await press(/^Beach house/);
  expect(await screen.findByLabelText('Labor: R$ 1.500')).toBeTruthy();
  expect(screen.getByLabelText('Other: R$ 10')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Flooring, R$ 1.400,40, Labor 1.000   Materials 400, R$ 2.000 outstanding' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Roof, R$ 500, Labor 500, Contract paid in full' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Gate, R$ 0, Nothing yet' })).toBeTruthy();
  await press('Outstanding: R$ 2.000');
  expect(await screen.findByLabelText('Left on contracts: R$ 2.000')).toBeTruthy();
  expect(screen.getByLabelText('Bills not paid: R$ 0')).toBeTruthy();
  await press(/^Not in a subcontract/);
  expect(await screen.findByText('Marcos Pereira')).toBeTruthy();
  await press('Back to Beach house');
  await press(/^Flooring/);
  expect(await screen.findByText('Flooring')).toBeTruthy();
  await press('Back to Beach house');
  await press('Back to Projects');
  expect(await screen.findByRole('button', { name: /^Lisbon trip/ })).toBeTruthy();
});

test('a new subcontract is made inside its project', async () => {
  house();
  await render(<App />);
  await press(/^Beach house/);
  await press('New subcontract');
  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Garden');
  await press('Create');
  expect(await screen.findByText('Start here')).toBeTruthy();
  expect(posts('/api/projects').map((c) => c.body)).toEqual([{ name: 'Garden', partOf: 'beach-house' }]);
});

test('projects are put in a new one, and those with its name are picked already', async () => {
  house();
  for (const one of Object.values(projects)) one.partOf = null;
  await render(<App />);
  await press(/^Beach house, /);
  await press('Details');
  await press(/^Put projects in it/);
  expect(await screen.findByRole('checkbox', { name: 'Beach house - Roof', checked: true })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'Lisbon trip', checked: false })).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Beach house - Gate' }));
  await press('Save');
  expect(await screen.findByText(/^2 subcontracts\./)).toBeTruthy();
  expect(posts('/part-of').map((c) => [c.path, c.body])).toEqual([
    ['/api/projects/beach-house-flooring/part-of', { to: 'beach-house' }],
    ['/api/projects/beach-house-roof/part-of', { to: 'beach-house' }],
  ]);
});

test('when some are not saved it says so, and a second try sends only the rest', async () => {
  house();
  for (const one of Object.values(projects)) one.partOf = null;
  await render(<App />);
  await press(/^Beach house, /);
  await press('Details');
  await press(/^Put projects in it/);
  meanwhile = (path) => (path.includes('roof/part-of') ? 500 : undefined);
  await press('Save');
  expect(await screen.findByText(/^Not all of them were saved/)).toBeTruthy();
  meanwhile = null;
  calls = [];
  await press('Save');
  expect(await screen.findByText(/^3 subcontracts\./)).toBeTruthy();
  expect(posts('/part-of').map((c) => c.path)).toEqual(['/api/projects/beach-house-roof/part-of']);
});

test('a subcontract is taken out from its details', async () => {
  house();
  await render(<App />);
  await press(/^Beach house/);
  await press(/^Roof/);
  await press('Details');
  await press('Part of, Beach house');
  await press('Nothing');
  await waitFor(() => expect(projects['beach-house-roof'].partOf).toBeNull());
  expect(await screen.findByRole('button', { name: 'Part of, Nothing' })).toBeTruthy();
});

test('an older server offers no subcontracts', async () => {
  await details();
  expect(await screen.findByText('This project')).toBeTruthy();
  expect(screen.queryByText('Part of')).toBeNull();
  expect(screen.queryByText('Put projects in it')).toBeNull();
});

test('a receipt that is added from a project with subcontracts asks which one', async () => {
  house();
  await render(<App />);
  await press(/^Beach house/);
  await press('Add receipts');
  await press(/^Type it in/);
  await press('Project, none');
  expect(await screen.findByRole('button', { name: 'Flooring' })).toBeTruthy();
  await press('Flooring');
  expect(await screen.findByRole('button', { name: 'Project, Beach house - Flooring' })).toBeTruthy();
});

describe('sharing', () => {
  type Role = 'owner' | 'member' | 'reviewer';
  let roles: Record<string, Role>;
  let people: { people: object[]; links: object[] };
  let questions: object[];
  const given = (slug: string, role: Role, from: string | null = null) => ({ slug, name: slug, role, from });
  const shared = Share.share as jest.Mock;

  beforeEach(() => {
    roles = {};
    questions = [];
    people = { people: [{ id: 'ana', name: 'Ana Duarte', email: 'ana@example.com', role: 'member', allProjects: false, projects: [given('beach-house', 'member')] }], links: [] };
    shared.mockReset().mockResolvedValue({ action: 'sharedAction' });
    const usual = global.fetch as jest.Mock;
    global.fetch = jest.fn(async (url: string, init: { body?: string }) => {
      const path = url.replace('https://api.iproject.app', '');
      const body = init.body ? JSON.parse(init.body) : undefined;
      const ours = /^\/api\/(people|invites)|\/reviews$/.test(path);
      if (!ours) {
        const response = await usual(url, init);
        return { ...response, json: async () => {
          const answer = await response.json();
          if (path === '/api/projects' && !body) return { projects: answer.projects.map((p: { slug: string }) => ({ ...p, role: roles[p.slug] ?? 'owner' })) };
          return path === '/api/inbox' && !body ? { ...answer, questions } : answer;
        } };
      }
      calls.push({ path, body });
      const status = meanwhile?.(path, body) ?? 200;
      const answer = path === '/api/people' ? people
        : path === '/api/invites' ? { id: 'l1', url: 'https://iproject.app/join/abc' }
          : path.endsWith('/reviews') ? { entryId: body.entryId, state: body.state, note: body.note ?? '', at: '2026-12-13T10:00:00Z', by: { id: body.by ?? 'me', name: 'Marcos' }, mine: !body.by }
            : { stopped: true };
      return { ok: status === 200, status, json: async () => answer };
    }) as never;
  });

  const toPeople = async () => {
    await render(<App />);
    await press('You, people, color and sign out');
    await press(/^People/);
  };

  test('a house is shared with its subcontracts, and the link goes to another app', async () => {
    house();
    await toPeople();
    await press('Share with someone');
    await fireEvent.changeText(await screen.findByLabelText('Who'), 'Paulo Duarte');
    await fireEvent.press(screen.getByRole('radio', { name: 'Reviewer' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Beach house' }));
    expect(screen.getByRole('checkbox', { name: 'Flooring', checked: true, disabled: true })).toBeTruthy();
    await press('Send the link');
    expect(await screen.findByText('https://iproject.app/join/abc')).toBeTruthy();
    expect(posts('/api/invites')[0].body).toEqual({ name: 'Paulo Duarte', role: 'reviewer', projects: ['beach-house'] });
    expect(shared).toHaveBeenCalledWith({ message: expect.stringContaining('https://iproject.app/join/abc') });
  });

  test('a link without a name or a project is not made', async () => {
    house();
    await toPeople();
    await press('Share with someone');
    await press('Send the link');
    expect(await screen.findByText('Who is it for?')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Who'), 'Paulo');
    await press('Send the link');
    expect(await screen.findByText('Pick at least one project.')).toBeTruthy();
    expect(posts('/api/invites')).toEqual([]);
  });

  test('sharing stops only after a second time', async () => {
    house();
    await toPeople();
    await press(/^Ana Duarte, Editor, Beach house/);
    await press(/^Stop sharing/);
    expect(await screen.findByText('Ana Duarte stops seeing your projects at once.')).toBeTruthy();
    expect(posts('/api/people/')).toEqual([]);
    await press('Stop sharing');
    await waitFor(() => expect(posts('/api/people/')).toEqual([{ path: '/api/people/ana', body: { stop: true } }]));
    expect(await screen.findByRole('button', { name: 'Share with someone' })).toBeTruthy();
  });

  test('a change that fails stays open and says so', async () => {
    house();
    await toPeople();
    await press(/^Ana Duarte/);
    await fireEvent.press(screen.getByRole('radio', { name: 'Reviewer' }));
    meanwhile = (path) => (path === '/api/people/ana' ? 500 : undefined);
    await press('Save');
    expect(await screen.findByText(/^That did not work/)).toBeTruthy();
    meanwhile = null;
    await press('Save');
    await waitFor(() => expect(posts('/api/people/ana').at(-1)?.body).toEqual({ role: 'reviewer', projects: ['beach-house'] }));
  });

  test('a project tells who can see it', async () => {
    house();
    await render(<App />);
    await press(/^Lisbon trip/);
    await press('Details');
    await press(/^Who can see it/);
    expect(await screen.findByText('Only you can open it.')).toBeTruthy();
  });

  test('a project goes into a shared one only after the people are named', async () => {
    house();
    projects['lisbon-trip'].partOf = null;
    await render(<App />);
    await press(/^Lisbon trip/);
    await press('Details');
    await press('Part of, Nothing');
    await press('Beach house');
    expect(await screen.findByText('These people get access to what you put together: Ana Duarte (Editor).')).toBeTruthy();
    expect(posts('/part-of')).toEqual([]);
    await press('Put it in');
    await waitFor(() => expect(posts('/part-of').map((c) => c.body)).toEqual([{ to: 'beach-house' }]));
  });

  test('a project goes into one that nobody else sees at once', async () => {
    house();
    people.people = [];
    projects['lisbon-trip'].partOf = null;
    await render(<App />);
    await press(/^Lisbon trip/);
    await press('Details');
    await press('Part of, Nothing');
    await press('Beach house');
    await waitFor(() => expect(posts('/part-of').map((c) => c.body)).toEqual([{ to: 'beach-house' }]));
    expect(screen.queryByText('Put it in')).toBeNull();
  });

  test('a reviewer asks about an entry, and can change nothing', async () => {
    roles = { flooring: 'reviewer' };
    projects.flooring = { ...projects.flooring, reviews: [] };
    await openEntry();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add receipts' })).toBeNull();
    await press('A question');
    await fireEvent.changeText(await screen.findByLabelText('What is your question?'), 'This one was 4.500.');
    await press('Send the question');
    expect(await screen.findByText('You asked')).toBeTruthy();
    expect(posts('/reviews')).toEqual([{ path: '/api/projects/flooring/reviews', body: { entryId: 'm7', state: 'question', note: 'This one was 4.500.' } }]);
  });

  test('a reviewer says that an entry is right', async () => {
    roles = { flooring: 'reviewer' };
    projects.flooring = { ...projects.flooring, reviews: [] };
    await openEntry();
    await press('It is right');
    expect(await screen.findByText('You said that it is right')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'It is right' })).toBeNull();
  });

  test('a reviewer sees no way to change the project or its contract, and no people', async () => {
    roles = { flooring: 'reviewer' };
    await render(<App />);
    await press(/^Flooring/);
    await press('Details');
    await press(/^The agreed price/);
    expect(await screen.findByText('The price')).toBeTruthy();
    for (const name of ['Edit', 'Add a payment', 'Add receipts', /^Who can see it/, /^Delete project/]) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  test('the owner finds a question in the inbox and settles it', async () => {
    const asks = { entryId: 'm7', state: 'question' as const, note: 'This one was 4.500.', at: '2026-12-13T10:00:00Z', by: { id: 'marcos', name: 'Marcos Pereira' }, mine: false };
    projects.flooring = { ...projects.flooring, reviews: [asks] };
    questions = [{ ...asks, projectSlug: 'flooring', projectName: 'Flooring', entry: { payee: 'Marcos Pereira', date: '2026-12-11', amount: 4000, currency: 'BRL' } }];
    await render(<App />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'Inbox 1' }));
    await press(/^Marcos Pereira asks/);
    await press('Settled');
    await waitFor(() => expect(posts('/reviews')).toEqual([{ path: '/api/projects/flooring/reviews', body: { entryId: 'm7', state: 'settled', by: 'marcos' } }]));
    expect(await screen.findByText(/asked. Settled$/)).toBeTruthy();
    expect(screen.queryByText('Is this right?')).toBeNull();
  });
});

describe('a link that shares projects', () => {
  const LINK = 'https://iproject.app/join/abc_D-9';
  let first: string | null;
  let opens: (url: string) => void;
  const accepted = () => posts('/api/invites/accept');

  beforeEach(() => {
    first = LINK;
    opens = () => undefined;
    (signIn as jest.Mock).mockReset().mockResolvedValue(true);
    (signOut as jest.Mock).mockClear();
    jest.spyOn(Linking, 'getInitialURL').mockImplementation(async () => first);
    const listeners = new Set<(event: { url: string }) => void>();
    jest.spyOn(Linking, 'addEventListener').mockImplementation(((_: string, run: (event: { url: string }) => void) => {
      listeners.add(run);
      return { remove: () => listeners.delete(run) };
    }) as never);
    opens = (url) => listeners.forEach((run) => run({ url }));
    const usual = global.fetch as jest.Mock;
    global.fetch = jest.fn(async (url: string, init: { body?: string }) => {
      if (!url.endsWith('/api/invites/accept')) return usual(url, init);
      const body = JSON.parse(init.body ?? '');
      calls.push({ path: '/api/invites/accept', body });
      const status = meanwhile?.('/api/invites/accept', body) ?? 200;
      const made = status === 200 ? [make('Beach house')] : [];
      return { ok: status === 200, status, json: async () => ({ projects: made }) };
    }) as never;
  });
  afterEach(() => jest.restoreAllMocks());

  test('opens the projects only after a tap, and then shows them in the list', async () => {
    await render(<App />);
    expect(await screen.findByText('Projects were shared with you')).toBeTruthy();
    expect(await screen.findByText(/^You are signed in as ana@example.com/)).toBeTruthy();
    expect(accepted()).toEqual([]);
    await press('Open the projects');
    expect(await screen.findByText('You can open these now')).toBeTruthy();
    expect(screen.getByText('Beach house')).toBeTruthy();
    expect(accepted().map((c) => c.body)).toEqual([{ token: 'abc_D-9' }]);
    await press('See the projects');
    expect(await screen.findByRole('button', { name: /^Beach house/ })).toBeTruthy();
    expect(screen.queryByText('You can open these now')).toBeNull();
  });

  test('waits until the person has signed in', async () => {
    mockSign.inside = false;
    await render(<App />);
    expect(await screen.findByText('Projects were shared with you. Sign in to open them.')).toBeTruthy();
    await press('Sign in');
    expect(await screen.findByRole('button', { name: 'Open the projects' })).toBeTruthy();
    expect(accepted()).toEqual([]);
  });

  test('comes back after another account signs in', async () => {
    await render(<App />);
    await press('Use another account');
    await press('Sign in');
    await press('Open the projects');
    expect(signOut).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(accepted().map((c) => c.body)).toEqual([{ token: 'abc_D-9' }]));
  });

  test.each([[410, /^This link was used already/], [409, /^This is your own link/]])('that the server refuses with %s says why and cannot be tried again', async (status, says) => {
    await render(<App />);
    meanwhile = (path) => (path === '/api/invites/accept' ? status : undefined);
    await press('Open the projects');
    expect(await screen.findByText(says)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open the projects' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use another account' })).toBeNull();
  });

  test('can be tried again when there was no connection', async () => {
    await render(<App />);
    meanwhile = (path) => {
      if (path === '/api/invites/accept') throw new TypeError('Network request failed');
    };
    await press('Open the projects');
    expect(await screen.findByText(/^That did not work/)).toBeTruthy();
    meanwhile = null;
    await press('Open the projects');
    expect(await screen.findByText('You can open these now')).toBeTruthy();
  });

  test('that arrives while the app is open keeps what is open under it', async () => {
    first = null;
    await openEntry();
    await press('Edit');
    await fireEvent.changeText(await screen.findByLabelText('Paid to'), 'Marcos P.');
    await act(async () => opens(LINK));
    await press('Open the projects');
    await press('See the projects');
    await waitFor(() => expect(screen.queryByText('You can open these now')).toBeNull());
    expect(screen.getByDisplayValue('Marcos P.')).toBeTruthy();
  });

  test('can be closed without using it up', async () => {
    await render(<App />);
    await screen.findByText('Projects were shared with you');
    await press('Close');
    await waitFor(() => expect(screen.queryByText('Projects were shared with you')).toBeNull());
    expect(accepted()).toEqual([]);
  });

  test.each([null, 'app.iproject.phone://auth?code=1', 'https://iproject.app/', 'https://iproject.app/join/', 'https://iproject.app/projects/join/abc', 'https://example.com/join/abc', 'app.iproject.phone://join/abc', 'https://iproject.app.example.com/join/abc'])('is not %s', (url) => {
    expect(joinToken(url)).toBeNull();
  });

  test.each([LINK, `${LINK}/`, `${LINK}?from=chat`])('is %s', (url) => {
    expect(joinToken(url)).toBe('abc_D-9');
  });
});
