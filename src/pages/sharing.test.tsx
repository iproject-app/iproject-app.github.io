import { beforeEach, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const auth = { isAuthenticated: true, isLoading: false, user: { sub: 'me', name: 'Joana', email: 'joana@example.com' } as object | undefined, error: undefined as Error | undefined, loginWithRedirect: vi.fn(), logout: vi.fn(), getAccessTokenSilently: async () => 'token' };
vi.mock('@auth0/auth0-react', () => ({
  useAuth0: () => auth,
  withAuthenticationRequired: (Inside: React.ComponentType) => Inside,
}));

import App from '../App';
import { renderWithProviders } from '../test/helpers';

type Role = 'owner' | 'member' | 'reviewer';
const entry = { id: 'e1', date: '2026-12-11', category: 'Labor', payer: 'Joana', payee: 'Marcos Pereira', description: 'Weekly payment', amount: 4000, currency: 'BRL', kind: 'expense' };
const listed = (slug: string, name: string, role: Role, partOf: string | null = null) => ({ slug, name, role, partOf, expenseCount: 1, total: 4000 });
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000 - 60_000).toISOString();
let projects: ReturnType<typeof listed>[];
let people: object | number;
let reviews: object[];
let questions: object[];
let refuses: Record<string, number>;
let sent: { path: string; body: unknown }[];

beforeEach(() => {
  Object.assign(auth, { isAuthenticated: true, error: undefined });
  auth.loginWithRedirect.mockReset();
  projects = [listed('house', 'Beach house', 'owner'), listed('floor', 'Beach house - Flooring', 'owner', 'house'), listed('trip', 'Lisbon trip', 'owner')];
  people = {
    people: [{ id: 'ana', name: 'Ana Duarte', email: 'ana@example.com', role: 'member', allProjects: false, questions: 0, projects: [{ slug: 'house', name: 'Beach house', role: 'member', from: null }, { slug: 'floor', name: 'Beach house - Flooring', role: 'member', from: 'house' }] }],
    links: [{ id: 'l1', name: 'Rita Campos', role: 'reviewer', allProjects: false, projects: [{ slug: 'trip', name: 'Lisbon trip' }], expiresAt: inDays(5), expired: false }],
  };
  reviews = [];
  questions = [];
  refuses = {};
  sent = [];
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (init.method === 'POST') sent.push({ path, body });
    const answer = (json: object | null, status = 200) => new Response(JSON.stringify(json), { status });
    if (refuses[path]) return answer({ error: 'no' }, refuses[path]);
    if (path === '/api/projects') return answer({ projects });
    if (path === '/api/people') return typeof people === 'number' ? answer({}, people) : answer(people);
    if (path === '/api/invites') return answer({ id: 'l2', url: 'https://iproject.app/join/abc' });
    if (path === '/api/invites/accept') return answer({ projects: [{ slug: 'floor', name: 'Flooring', role: 'reviewer' }] });
    if (path.startsWith('/api/people/')) return answer({ stopped: true });
    if (path === '/api/inbox') return answer({ items: [], questions });
    if (path.endsWith('/reviews')) return answer({ entryId: body.entryId, state: body.state, note: body.note ?? '', at: '2026-12-13T10:00:00Z', by: { id: body.by ?? 'me', name: body.by ? 'Marcos Pereira' : 'Joana' }, mine: !body.by });
    const slug = /project=([\w-]+)/.exec(path)?.[1];
    return answer({ slug, name: projects.find((p) => p.slug === slug)?.name, currency: 'BRL', customCategories: [], contacts: [], expenses: [entry], reviews, revision: 1 });
  }));
});

const open = (route: string, language: 'en' | 'pt' = 'en') => {
  renderWithProviders(<App />, { route, language });
  return userEvent.setup();
};
const last = () => sent[sent.length - 1];

test('the list says who can open what, and which links wait', async () => {
  open('/people');
  const ana = (await screen.findByText('Ana Duarte')).closest('li')!;
  expect(within(ana).getByText('Editor')).toBeInTheDocument();
  expect(within(ana).getByText('Beach house')).toBeInTheDocument();
  expect(screen.getByText('Link not opened yet. 5 days left')).toBeInTheDocument();
});

test('sharing a project includes its subcontracts, and gives a link to send', async () => {
  const user = open('/people');
  await user.click(await screen.findByRole('button', { name: 'Share with someone' }));
  await user.type(screen.getByLabelText('Who'), 'Paulo Duarte');
  await user.click(screen.getByRole('radio', { name: /Reviewer/ }));
  await user.click(screen.getByRole('checkbox', { name: 'Beach house' }));
  const inside = screen.getByRole('checkbox', { name: 'Beach house - Flooring' });
  expect(inside).toBeChecked();
  expect(inside).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Make the link' }));
  expect(await screen.findByDisplayValue('https://iproject.app/join/abc')).toBeInTheDocument();
  expect(last()).toEqual({ path: '/api/invites', body: { name: 'Paulo Duarte', role: 'reviewer', projects: ['house'] } });
  expect(screen.getByRole('link', { name: 'Send by WhatsApp' })).toHaveAttribute('href', expect.stringContaining(encodeURIComponent('https://iproject.app/join/abc')));
});

test('a link without a name or a project is not made', async () => {
  const user = open('/people');
  await user.click(await screen.findByRole('button', { name: 'Share with someone' }));
  await user.click(screen.getByRole('button', { name: 'Make the link' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Who is it for?');
  await user.type(screen.getByLabelText('Who'), 'Paulo');
  await user.click(screen.getByRole('button', { name: 'Make the link' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Pick at least one project.');
  expect(sent).toEqual([]);
});

test('a new link replaces the one that was not opened', async () => {
  const user = open('/people');
  await user.click(await screen.findByRole('button', { name: 'Make a new link: Rita Campos' }));
  await user.click(screen.getByRole('button', { name: 'Make a new link' }));
  await screen.findByDisplayValue('https://iproject.app/join/abc');
  expect(last().body).toEqual({ name: 'Rita Campos', role: 'reviewer', projects: ['trip'], replaces: 'l1' });
});

test('a change sends the role and every project that stays', async () => {
  const user = open('/people');
  await user.click(await screen.findByRole('button', { name: 'Change: Ana Duarte' }));
  await user.click(screen.getByRole('checkbox', { name: 'Lisbon trip' }));
  await user.click(screen.getByRole('radio', { name: /Reviewer/ }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(last()).toEqual({ path: '/api/people/ana', body: { role: 'reviewer', projects: ['house', 'trip'] } }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

test('sharing stops only after a second time', async () => {
  const user = open('/people');
  await user.click(await screen.findByRole('button', { name: 'Change: Ana Duarte' }));
  await user.click(screen.getByRole('button', { name: 'Stop sharing' }));
  expect(sent).toEqual([]);
  await user.click(screen.getByRole('button', { name: 'Stop sharing' }));
  await waitFor(() => expect(last()).toEqual({ path: '/api/people/ana', body: { stop: true } }));
});

test('somebody who owns no project has no list of people', async () => {
  people = 403;
  projects = [listed('floor', 'Flooring', 'reviewer')];
  open('/');
  await screen.findByRole('link', { name: 'Inbox' });
  await screen.findByText('Flooring');
  expect(screen.queryByRole('link', { name: 'People' })).not.toBeInTheDocument();
  expect(screen.queryByText('Drop receipts here, as many as you like')).not.toBeInTheDocument();
});

test('a reviewer reads in Portuguese, asks, and can change nothing', async () => {
  people = 403;
  projects = [listed('floor', 'Flooring', 'reviewer')];
  const user = open('/projects/floor', 'pt');
  await user.click((await screen.findAllByRole('button', { name: /Marcos Pereira/ }))[0]);
  expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Excluir/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Adicionar/ })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Uma dúvida' }));
  await user.type(screen.getByLabelText('Qual é a sua dúvida?'), 'Este foi 4.500.');
  await user.click(screen.getByRole('button', { name: 'Enviar a dúvida' }));
  expect(await screen.findByText('Você perguntou')).toBeInTheDocument();
  expect(last()).toEqual({ path: '/api/projects/floor/reviews', body: { entryId: 'e1', state: 'question', note: 'Este foi 4.500.' } });
});

test('a reviewer says that an entry is right', async () => {
  projects = [listed('floor', 'Flooring', 'reviewer')];
  const user = open('/projects/floor');
  await user.click((await screen.findAllByRole('button', { name: /Marcos Pereira/ }))[0]);
  await user.click(screen.getByRole('button', { name: 'It is right' }));
  expect(await screen.findByText('You said that it is right')).toBeInTheDocument();
});

test('an answer that does not arrive keeps the question', async () => {
  projects = [listed('floor', 'Flooring', 'reviewer')];
  refuses['/api/projects/floor/reviews'] = 500;
  const user = open('/projects/floor');
  await user.click((await screen.findAllByRole('button', { name: /Marcos Pereira/ }))[0]);
  await user.click(screen.getByRole('button', { name: 'A question' }));
  await user.type(screen.getByLabelText('What is your question?'), 'Why?');
  await user.click(screen.getByRole('button', { name: 'Send the question' }));
  expect(await screen.findByText(/That did not work/)).toBeInTheDocument();
  expect(screen.getByLabelText('What is your question?')).toHaveValue('Why?');
});

test('the owner finds a question in the inbox and settles it', async () => {
  questions = [{ entryId: 'e1', state: 'question', note: 'This one was 4.500.', at: '2026-12-13T10:00:00Z', by: { id: 'marcos', name: 'Marcos Pereira' }, mine: false, projectSlug: 'floor', projectName: 'Flooring', entry: { payee: 'Marcos Pereira', date: '2026-12-11', amount: 4000, currency: 'BRL' } }];
  const user = open('/inbox');
  expect(await screen.findByText('This one was 4.500.')).toBeInTheDocument();
  expect(screen.getByLabelText('1 waiting')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Settled' }));
  await waitFor(() => expect(screen.queryByText('This one was 4.500.')).not.toBeInTheDocument());
  expect(last()).toEqual({ path: '/api/projects/floor/reviews', body: { entryId: 'e1', state: 'settled', by: 'marcos' } });
});

test('an owner reads the answers, and is not asked', async () => {
  reviews = [{ entryId: 'e1', state: 'right', note: '', at: '2026-12-13T10:00:00Z', by: { id: 'marcos', name: 'Marcos Pereira' }, mine: false }];
  const user = open('/projects/floor');
  await user.click((await screen.findAllByRole('button', { name: /Marcos Pereira/ }))[0]);
  expect(screen.getByText('Marcos Pereira: right')).toBeInTheDocument();
  expect(screen.queryByText('Is this right?')).not.toBeInTheDocument();
});

test('an editor adds entries, and cannot rename, delete or group the project', async () => {
  projects = [listed('floor', 'Flooring', 'member'), listed('trip', 'Lisbon trip', 'owner')];
  const user = open('/projects/floor');
  await user.click(await screen.findByRole('button', { name: 'Project settings' }));
  expect(screen.getByLabelText('Project name')).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Delete project' })).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Part of')).not.toBeInTheDocument();
});

test('putting a project in a shared one names who will see it', async () => {
  const user = open('/projects/trip');
  await user.click(await screen.findByRole('button', { name: 'Project settings' }));
  await user.selectOptions(await screen.findByLabelText('Part of'), 'Beach house');
  expect(await screen.findByText('These people get access to what you put together: Ana Duarte (Editor).')).toBeInTheDocument();
  expect(sent).toEqual([]);
});

test('a link opens projects after the person agrees', async () => {
  const user = open('/join/abc');
  expect(await screen.findByText(/signed in as joana@example.com/)).toBeInTheDocument();
  expect(sent).toEqual([]);
  await user.click(screen.getByRole('button', { name: 'Open the projects' }));
  expect(await screen.findByText('Flooring')).toBeInTheDocument();
  expect(last()).toEqual({ path: '/api/invites/accept', body: { token: 'abc' } });
});

test('a link comes back to itself after signing in', async () => {
  Object.assign(auth, { isAuthenticated: false });
  window.history.replaceState(null, '', '/join/abc');
  const user = open('/join/abc');
  await user.click(await screen.findByRole('button', { name: 'Sign in' }));
  expect(auth.loginWithRedirect).toHaveBeenCalledWith({ appState: { returnTo: '/join/abc' } });
  window.history.replaceState(null, '', '/');
});

test.each([[410, /used already/], [409, /your own link/]])('a link that is refused with %s says why', async (status, says) => {
  refuses['/api/invites/accept'] = status;
  const user = open('/join/abc');
  await user.click(await screen.findByRole('button', { name: 'Open the projects' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(says);
  expect(screen.queryByRole('button', { name: 'Open the projects' })).not.toBeInTheDocument();
});

test('an account that may not sign in can try another one', async () => {
  Object.assign(auth, { isAuthenticated: false, error: new Error('access_denied') });
  const user = open('/');
  await user.click(await screen.findByRole('button', { name: 'Try another account' }));
  expect(auth.loginWithRedirect).toHaveBeenCalledWith({ authorizationParams: { prompt: 'login' } });
});
