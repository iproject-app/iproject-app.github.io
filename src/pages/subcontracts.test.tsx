import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { ProjectDataProvider } from '../lib/ProjectDataProvider';
import type { Expense, ProjectData } from '../lib/types';
import { http, HttpResponse, makeServer } from '../test/msw';
import { renderWithProviders } from '../test/helpers';
import { Home } from './Home';
import { ProjectView } from './ProjectView';

vi.mock('@auth0/auth0-react', () => {
  const ctx = { isAuthenticated: true, user: { sub: 'auth0|owner' }, getAccessTokenSilently: async () => 'fake-token', loginWithRedirect: vi.fn() };
  return { useAuth0: () => ctx };
});

const server = makeServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const paid = (id: string, amount: number, category: string): Expense =>
  ({ id, date: '2026-05-04', category, payer: 'Ana', payee: 'Rui', description: `Entry ${id}`, amount });
type Stored = ProjectData & { partOf?: string | null };
const one = (slug: string, name: string, partOf: string | null, more: Partial<ProjectData> = {}): Stored =>
  ({ slug, name, partOf, currency: 'BRL', contacts: [], customCategories: [], expenses: [], ...more });

function open(route = '/', role = 'owner') {
  const stored: Record<string, Stored> = {
    house: one('house', 'Beach house', null, { expenses: [paid('z', 10, 'Tax')] }),
    floor: one('floor', 'Beach house - Flooring', 'house', { expenses: [paid('a', 1000, 'Labor'), paid('b', 400, 'Materials')], plannedLabor: 3000 }),
    roof: one('roof', 'Beach house - Roof', 'house', { expenses: [paid('c', 500, 'Labor')], plannedLabor: 500 }),
    trip: one('trip', 'Lisbon trip', null),
  };
  const sent: unknown[] = [];
  const list = () => Object.values(stored).map(({ slug, name, partOf }) => ({ slug, name, partOf, role, expenseCount: 0, total: 0 }));
  server.use(
    http.get('*/api/projects', () => HttpResponse.json({ projects: list() })),
    http.get('*/api/data', ({ request }) => {
      const data = stored[new URL(request.url).searchParams.get('project') ?? ''];
      return HttpResponse.json({ ...data, partOf: undefined, revision: 1 });
    }),
    http.post('*/api/data', () => HttpResponse.json({ ok: true, revision: 2 })),
    http.post('*/api/projects', async ({ request }) => {
      const body = await request.json() as { name: string; partOf?: string };
      sent.push(body);
      stored.gate = one('gate', body.name, body.partOf ?? null);
      return HttpResponse.json({ slug: 'gate', name: body.name });
    }),
    http.post('*/api/projects/:slug/part-of', async ({ request, params }) => {
      const { to } = await request.json() as { to: string | null };
      sent.push([params.slug, to]);
      stored[String(params.slug)].partOf = to;
      return HttpResponse.json({ ok: true, partOf: to });
    }),
  );
  renderWithProviders(
    <ProjectDataProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/projects/:slug" element={<ProjectView />} />
      </Routes>
    </ProjectDataProvider>,
    { route },
  );
  return { sent, user: userEvent.setup() };
}
const amounts = (text: string | null) => (text ?? '').replace(/\s+/g, ' ');

it('lists a project once, with what it and its subcontracts add up to', async () => {
  open();
  const card = await screen.findByRole('link', { name: /^Beach house/ });
  await waitFor(() => expect(amounts(card.textContent)).toBe('Beach houseR$ 1.910,00LaborR$ 1.500,00MaterialsR$ 400,00R$ 2.000,00 outstanding'));
  expect(screen.getByRole('link', { name: /^Lisbon trip/ })).toHaveTextContent('Nothing yet');
  expect(screen.queryByText(/Flooring/)).not.toBeInTheDocument();
});

it.each([[500, {}], [200, {}], [200, null]])('says when the amounts of a project did not load (%s %j)', async (status, body) => {
  open();
  server.use(http.get('*/api/data', () => HttpResponse.json(body, { status })));
  expect(await screen.findAllByText("The amounts didn't load.")).toHaveLength(2);
});

it('opens a project on its subcontracts, and its own entries from there', async () => {
  const { user } = open('/projects/house');
  const roof = await screen.findByRole('link', { name: /^Roof/ });
  await waitFor(() => expect(roof).toHaveTextContent('Contract paid in full'));
  expect(screen.getByText('Left on contracts').nextSibling).toHaveTextContent('2.000,00');
  expect(screen.queryByText('→ Rui')).not.toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: /^Not in a subcontract/ }));
  expect(await within(await screen.findByRole('table')).findByText('Entry z')).toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: '← Beach house' }));
  await user.click(await screen.findByRole('link', { name: /^Flooring/ }));
  expect(await screen.findByRole('heading', { name: 'Flooring' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '← Beach house' })).toBeInTheDocument();
});

it('makes a new subcontract inside its project', async () => {
  const { user, sent } = open('/projects/house');
  await user.click(await screen.findByRole('button', { name: '+ New subcontract' }));
  await user.type(await screen.findByLabelText('Name'), 'Gate');
  await user.click(screen.getByRole('button', { name: 'Create' }));
  expect(await screen.findByRole('heading', { name: 'Gate' })).toBeInTheDocument();
  expect(sent).toEqual([{ name: 'Gate', partOf: 'house' }]);
});

const settings = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Project settings' }));
  return within(screen.getByRole('dialog'));
};

it('puts projects in another one and takes them out, from the settings', async () => {
  const { user, sent } = open('/projects/house');
  await screen.findByRole('link', { name: /^Roof/ });
  const dialog = await settings(user);
  await user.click(dialog.getByRole('checkbox', { name: 'Lisbon trip' }));
  await user.click(dialog.getByRole('checkbox', { name: 'Beach house - Roof' }));
  await user.click(dialog.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByRole('link', { name: /^Lisbon trip/ })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /^Roof/ })).not.toBeInTheDocument();
  expect(sent).toEqual([['roof', null], ['trip', 'house']]);
});

it('a project joins another one from its own settings', async () => {
  const { user, sent } = open('/projects/trip');
  await screen.findByText('No entries yet.');
  const dialog = await settings(user);
  await user.selectOptions(dialog.getByLabelText('Part of'), 'Beach house');
  await user.click(dialog.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByRole('link', { name: '← Beach house' })).toBeInTheDocument();
  expect(sent).toEqual([['trip', 'house']]);
});

it('only an owner can put projects together', async () => {
  const { user } = open('/projects/trip', 'member');
  await screen.findByText('No entries yet.');
  const dialog = await settings(user);
  expect(dialog.queryByLabelText('Part of')).not.toBeInTheDocument();
  expect(dialog.queryByText('Subcontracts')).not.toBeInTheDocument();
});
