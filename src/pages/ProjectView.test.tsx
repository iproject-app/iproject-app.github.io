import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { ProjectDataProvider } from '../lib/ProjectDataProvider';
import { http, HttpResponse, makeServer } from '../test/msw';
import { renderWithProviders } from '../test/helpers';
import { Home } from './Home';
import { ProjectView } from './ProjectView';
import type { ProjectData } from '../lib/types';

vi.mock('@auth0/auth0-react', () => {
  const ctx = {
    isAuthenticated: true,
    user: { sub: 'auth0|owner' },
    getAccessTokenSilently: async () => 'fake-token',
    loginWithRedirect: vi.fn(),
  };
  return { useAuth0: () => ctx };
});

const server = makeServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => { server.resetHandlers(); vi.restoreAllMocks(); });
afterAll(() => server.close());

const data: ProjectData = {
  slug: 'back-wall', name: 'Back Wall', currency: 'BRL', contacts: [], customCategories: [],
  expenses: [{ id: 'one', date: '2026-05-04', category: 'Labor', payer: 'Joe', payee: 'Pedro', description: 'Original', amount: 500 }],
};

function renderProject(language: 'en' | 'pt' = 'en') {
  return renderWithProviders(
    <ProjectDataProvider>
      <Routes>
        <Route path="/projects/:slug" element={<ProjectView />} />
        <Route path="/" element={<Home />} />
      </Routes>
    </ProjectDataProvider>,
    { route: '/projects/back-wall', language },
  );
}

function unloadIsPrevented() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Project settings' }));
  return within(screen.getByRole('dialog'));
}

describe('Settings rename then save', () => {
  it.each(['new', 'old', 'old-with-revision', 'missing-rename-revision'] as const)('uses the correct revision with the %s server', async (version) => {
    let revision = version.startsWith('old') ? undefined : 7;
    const posted: unknown[] = [];
    server.use(
      http.get('*/api/data', () => HttpResponse.json({ ...data, revision })),
      http.post('*/api/projects/back-wall/rename', ({ request }) => {
        expect(request.headers.get('if-match')).toBe(revision === undefined ? null : `"${revision}"`);
        if (version === 'new') revision = 8;
        return HttpResponse.json({ slug: data.slug, name: 'Renamed', ...(version === 'new' ? { revision } : version === 'old-with-revision' ? { revision: 9 } : {}) });
      }),
      http.post('*/api/data', async ({ request }) => {
        const body = await request.json() as ProjectData & { revision?: number };
        posted.push(body);
        if (body.revision !== revision) return HttpResponse.json({ revision }, { status: 409 });
        return HttpResponse.json({ ok: true, revision: revision === undefined ? undefined : ++revision });
      }),
    );
    const user = userEvent.setup();
    renderProject();
    const dialog = await openSettings(user);
    await user.clear(dialog.getByLabelText('Project name'));
    await user.type(dialog.getByLabelText('Project name'), 'Renamed');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(posted).toEqual([expect.objectContaining({ name: 'Renamed', ...(version.startsWith('old') ? {} : { revision: version === 'new' ? 8 : 7 }) })]);
    expect(unloadIsPrevented()).toBe(false);
    // A following settings save uses the revision returned by POST /api/data.
    const again = await openSettings(user);
    await user.click(again.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(posted).toHaveLength(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('save recovery', () => {
  it.each([400, 409, 428])('retains blocked edits after project → Home → project for HTTP %s', async (status) => {
    let posts = 0;
    let gets = 0;
    server.use(
      http.get('*/api/data', () => { gets++; return HttpResponse.json({ ...data, revision: 7 }); }),
      http.post('*/api/data', () => { posts++; return HttpResponse.json({ revision: 8 }, { status }); }),
    );
    const user = userEvent.setup();
    renderProject();
    expect(unloadIsPrevented()).toBe(false);
    await user.click(await screen.findByRole('button', { name: /expand add expense/i }));
    await waitFor(() => expect(screen.getByLabelText(/^Date/)).toHaveFocus());
    await user.type(screen.getByLabelText(/^Payee/), 'Unsaved item');
    await user.type(screen.getByLabelText(/^Amount/), '123');
    await user.click(screen.getByRole('button', { name: 'Add expense' }));
    await screen.findByRole('button', { name: 'Reload latest' });
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent(status === 400 ? /data or revision is invalid/ : /saving is paused/);
    expect(unloadIsPrevented()).toBe(true);
    await user.click(screen.getByRole('link', { name: /All projects/ }));
    await screen.findByRole('heading', { name: 'Projects' });
    expect(unloadIsPrevented()).toBe(true); // guard remains active while ProjectView is unmounted
    await user.click(await screen.findByRole('link', { name: /Back Wall/ }));
    expect(await screen.findByRole('button', { name: 'Reload latest' })).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('→ Unsaved item')).toBeInTheDocument();
    // Once for the project, and once for its amounts on the list.
    await waitFor(() => expect(gets).toBe(2));
    // Attempt another save after remount; the conflict must still block POST.
    const dialog = await openSettings(user);
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(posts).toBe(1);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Reload latest' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(unloadIsPrevented()).toBe(false);
    expect(screen.queryByText('→ Unsaved item')).not.toBeInTheDocument();
  });

  it.each(['en', 'pt'] as const)('closes the expense modal on conflict and exposes translated recovery (%s)', async (language) => {
    server.use(
      http.get('*/api/data', () => HttpResponse.json({ ...data, revision: 7 })),
      http.post('*/api/data', () => HttpResponse.json({ revision: 8 }, { status: 409 })),
    );
    const user = userEvent.setup();
    renderProject(language);
    await user.click(await screen.findByText('→ Pedro'));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: language === 'en' ? 'Edit' : 'Editar' }));
    const amount = dialog.getByLabelText(language === 'en' ? 'Amount' : 'Valor');
    await user.clear(amount);
    await user.type(amount, '750');
    await user.click(dialog.getByRole('button', { name: language === 'en' ? 'Save changes' : 'Salvar alterações' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent(language === 'en' ? /saving is paused/ : /salvamento está pausado/);
    expect(screen.getByRole('button', { name: language === 'en' ? 'Reload latest' : 'Recarregar versão mais recente' })).toBeInTheDocument();
    expect(screen.queryByText(/Request failed/)).not.toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText(/750,00/)).toBeInTheDocument();
  });

  it('warns for pending writes after unmount and clears the guard after success', async () => {
    let resolve!: () => void;
    const gate = new Promise<void>((done) => { resolve = done; });
    let stored = data;
    let gets = 0;
    server.use(
      http.get('*/api/data', () => { gets++; return HttpResponse.json({ ...stored, revision: 7 }); }),
      http.post('*/api/data', async ({ request }) => {
        stored = await request.json() as ProjectData;
        await gate;
        return HttpResponse.json({ ok: true, revision: 8 });
      }),
    );
    const user = userEvent.setup();
    renderProject();
    await user.click(await screen.findByRole('button', { name: /expand add expense/i }));
    await waitFor(() => expect(screen.getByLabelText(/^Date/)).toHaveFocus());
    await user.type(screen.getByLabelText(/^Payee/), 'Pending item');
    await user.type(screen.getByLabelText(/^Amount/), '123');
    await user.click(screen.getByRole('button', { name: 'Add expense' }));
    expect(unloadIsPrevented()).toBe(true);
    await user.click(screen.getByRole('link', { name: /All projects/ }));
    expect(unloadIsPrevented()).toBe(true);
    await act(async () => { resolve(); });
    await waitFor(() => expect(unloadIsPrevented()).toBe(false));
    await user.click(await screen.findByRole('link', { name: /Back Wall/ }));
    expect(await screen.findByText('→ Pending item')).toBeInTheDocument();
    // Twice for the project, and once for its amounts on the list.
    await waitFor(() => expect(gets).toBe(3));
  });
});


describe('review regressions', () => {
  it('B1: a stale tab cannot rename and then overwrite another tab’s save', async () => {
    let stored = { ...data, revision: 7 };
    let renames = 0;
    const matches: (string | null)[] = [];
    let saves = 0;
    server.use(
      http.get('*/api/data', () => HttpResponse.json(stored)),
      http.post('*/api/data', async ({ request }) => {
        const body = await request.json() as typeof stored;
        if (body.revision !== stored.revision) return HttpResponse.json({ revision: stored.revision }, { status: 409 });
        saves++;
        stored = { ...body, revision: stored.revision + 1 };
        return HttpResponse.json({ ok: true, revision: stored.revision });
      }),
      http.post('*/api/projects/back-wall/rename', async ({ request }) => {
        renames++;
        const match = request.headers.get('if-match');
        matches.push(match);
        if (!match) return HttpResponse.json({ revision: stored.revision }, { status: 428 });
        if (match !== `"${stored.revision}"`) return HttpResponse.json({ revision: stored.revision }, { status: 409 });
        const body = await request.json() as { name: string };
        stored = { ...stored, name: body.name, revision: stored.revision + 1 };
        return HttpResponse.json({ name: stored.name, revision: stored.revision });
      }),
    );
    const user = userEvent.setup();
    renderProject(); // tab A loads revision 7
    const dialog = await openSettings(user);
    await user.clear(dialog.getByLabelText('Project name'));
    await user.type(dialog.getByLabelText('Project name'), 'Tab A draft');
    // Independent client/tab B saves revision 7 and advances the server to 8.
    await apiRequest('/api/data?project=back-wall', 'tab-b-token', {
      method: 'POST', body: { ...data, revision: 7, expenses: [{ ...data.expenses[0], description: 'Tab B edit' }] },
    });
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('button', { name: 'Reload latest' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/saving is paused/);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tab A draft' })).toBeInTheDocument();
    expect(unloadIsPrevented()).toBe(true);
    expect(stored.revision).toBe(8);
    expect(stored.name).toBe('Back Wall');
    expect(stored.expenses[0].description).toBe('Tab B edit');
    expect(saves).toBe(1); // only tab B wrote data
    expect(renames).toBe(1);
    expect(matches).toEqual(['"7"']);
    // The blocked session must not issue another rename, either.
    const again = await openSettings(user);
    await user.type(again.getByLabelText('Project name'), ' retry');
    await user.click(again.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(renames).toBe(1);
    expect(saves).toBe(1);
  });

  it.each([400, 409, 428])('rename HTTP %s blocks without a follow-up data POST', async (status) => {
    let saves = 0;
    server.use(
      http.get('*/api/data', () => HttpResponse.json({ ...data, revision: 7 })),
      http.post('*/api/projects/back-wall/rename', () => HttpResponse.json({ revision: 99 }, { status })),
      http.post('*/api/data', () => { saves++; return HttpResponse.json({ ok: true, revision: 100 }); }),
    );
    const user = userEvent.setup();
    renderProject();
    const dialog = await openSettings(user);
    await user.type(dialog.getByLabelText('Project name'), ' draft');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('button', { name: 'Reload latest' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(saves).toBe(0);
    expect(unloadIsPrevented()).toBe(true);
  });

  it('B2: a clean project refetches after Home navigation', async () => {
    let gets = 0;
    let stored = { ...data, revision: 7 };
    server.use(http.get('*/api/data', () => { gets++; return HttpResponse.json(stored); }));
    const user = userEvent.setup();
    renderProject();
    await within(await screen.findByRole('table')).findByText('Original');
    await user.click(screen.getByRole('link', { name: /All projects/ }));
    await screen.findByRole('heading', { name: 'Projects' });
    stored = { ...data, revision: 8, expenses: [{ ...data.expenses[0], description: 'Changed while away' }] };
    await user.click(await screen.findByRole('link', { name: /Back Wall/ }));
    expect(await within(await screen.findByRole('table')).findByText('Changed while away')).toBeInTheDocument();
    expect(screen.queryByText('Original')).not.toBeInTheDocument();
    // Twice for the project, and once for its amounts on the list.
    await waitFor(() => expect(gets).toBe(3));
    expect(unloadIsPrevented()).toBe(false);
  });

  it('deleting a dirty project evicts its session and disarms the unload guard', async () => {
    let gets = 0;
    server.use(
      http.get('*/api/data', () => { gets++; return HttpResponse.json({ ...data, revision: gets === 1 ? 7 : 1 }); }),
      http.post('*/api/data', () => HttpResponse.json({ revision: 8 }, { status: 409 })),
      http.post('*/api/projects/back-wall/delete', () => HttpResponse.json({ slug: 'back-wall', trashed: 'back-wall-trash' })),
    );
    const user = userEvent.setup();
    renderProject();
    const dialog = await openSettings(user);
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('button', { name: 'Reload latest' });
    expect(unloadIsPrevented()).toBe(true);
    const settings = await openSettings(user);
    await user.click(settings.getByRole('button', { name: 'Delete project' }));
    await user.click(settings.getByRole('button', { name: /Yes, delete/ }));
    await screen.findByRole('heading', { name: 'Projects' });
    expect(unloadIsPrevented()).toBe(false);
    // Simulate a new project with the same slug; no cached conflict or revision.
    await user.click(await screen.findByRole('link', { name: /Back Wall/ }));
    await within(await screen.findByRole('table')).findByText('Original');
    // Twice for the project, and once for its amounts on the list.
    await waitFor(() => expect(gets).toBe(3));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('moving an entry', () => {
  /** Two projects on a server that moves entries. */
  function twoProjects(refuse?: () => { status: number; body: object } | null) {
    const stored: Record<string, ProjectData & { revision: number }> = {
      'back-wall': { ...data, plannedLabor: 900, revision: 7 },
      electrical: { ...data, slug: 'electrical', name: 'Electrical', expenses: [], revision: 3 },
    };
    const moves: unknown[] = [];
    const saves: unknown[] = [];
    server.use(
      http.get('*/api/projects', () => HttpResponse.json({
        projects: Object.values(stored).map((p) => ({ slug: p.slug, name: p.name, expenseCount: 0, total: 0, role: 'owner' })),
      })),
      http.post('*/api/projects', async ({ request }) => {
        const { name } = await request.json() as { name: string };
        const slug = name.toLowerCase();
        stored[slug] = { ...data, slug, name, expenses: [], revision: 1 };
        return HttpResponse.json({ slug, name });
      }),
      http.get('*/api/data', ({ request }) => HttpResponse.json(stored[new URL(request.url).searchParams.get('project') ?? ''])),
      http.post('*/api/data', async ({ request }) => {
        const body = await request.json() as ProjectData & { revision: number };
        saves.push(body);
        stored['back-wall'] = { ...body, revision: body.revision + 1 };
        return HttpResponse.json({ ok: true, revision: body.revision + 1 });
      }),
      http.post('*/api/projects/back-wall/entries/one/move', async ({ request }) => {
        const body = await request.json() as { to: string; revision: number };
        moves.push(body);
        const refused = refuse?.();
        if (refused) return HttpResponse.json(refused.body, { status: refused.status });
        const from = stored['back-wall'];
        stored[body.to] = { ...stored[body.to], expenses: from.expenses };
        stored['back-wall'] = { ...from, expenses: [], revision: from.revision + 1 };
        return HttpResponse.json({ ok: true, to: body.to, moved: ['one'], revision: from.revision + 1, toRevision: 4 });
      }),
    );
    return { stored, moves, saves };
  }

  async function edit(user: ReturnType<typeof userEvent.setup>) {
    const [row] = await screen.findAllByText('→ Pedro');
    await user.click(row);
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await screen.findByRole('option', { name: 'Electrical' });
    return within(screen.getByRole('dialog'));
  }

  it('says what it does, moves the entry, and opens it in its new project', async () => {
    const { moves, saves } = twoProjects();
    const user = userEvent.setup();
    renderProject();
    const dialog = await edit(user);
    await user.selectOptions(dialog.getByLabelText('Project'), 'Electrical');
    expect(dialog.getByText('This payment stops counting toward the contract in Back Wall.')).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Save and move' }));
    expect(await screen.findByRole('heading', { name: 'Electrical' })).toBeVisible();
    expect(await screen.findByRole('heading', { name: 'Details' })).toBeVisible();
    expect(moves).toEqual([{ to: 'electrical', revision: 7 }]);
    expect(saves).toEqual([]);
  });

  it('saves other changes first, and makes a new project once when a move is tried again', async () => {
    let fail = true;
    const { stored, moves, saves } = twoProjects(() => (fail ? { status: 500, body: {} } : null));
    const user = userEvent.setup();
    renderProject();
    const dialog = await edit(user);
    await user.clear(dialog.getByLabelText(/^Amount/));
    await user.type(dialog.getByLabelText(/^Amount/), '600');
    await user.selectOptions(dialog.getByLabelText('Project'), 'New project');
    await user.click(dialog.getByRole('button', { name: 'Save and move' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Give the new project a name.');
    await user.type(dialog.getByLabelText('Name of the new project'), 'Well');
    await user.click(dialog.getByRole('button', { name: 'Save and move' }));
    await waitFor(() => expect(dialog.getByRole('alert')).toHaveTextContent('Saved, but not moved. Check your connection and try again.'));
    expect(saves).toHaveLength(1);
    fail = false;
    await user.click(dialog.getByRole('button', { name: 'Save and move' }));
    expect(await screen.findByRole('heading', { name: 'Well' })).toBeVisible();
    expect(Object.keys(stored)).toEqual(['back-wall', 'electrical', 'well']);
    expect(stored.well.expenses[0].amount).toBe(600);
    expect(moves).toHaveLength(2);
  });

  it('says which payment keeps a bill where it is', async () => {
    twoProjects(() => ({ status: 409, body: { error: 'divided', payment: 'one' } }));
    const user = userEvent.setup();
    renderProject();
    const dialog = await edit(user);
    await user.selectOptions(dialog.getByLabelText('Project'), 'Electrical');
    await user.click(dialog.getByRole('button', { name: 'Save and move' }));
    await waitFor(() => expect(dialog.getByRole('alert')).toHaveTextContent(/^Not moved\. The payment of R\$\s?500,00 on .* also pays something else/));
    expect(screen.queryByRole('button', { name: 'Reload latest' })).not.toBeInTheDocument();
  });

  it('asks for a reload when the project changed on the server', async () => {
    twoProjects(() => ({ status: 409, body: { error: 'revision conflict', revision: 9 } }));
    const user = userEvent.setup();
    renderProject();
    const dialog = await edit(user);
    await user.selectOptions(dialog.getByLabelText('Project'), 'Electrical');
    await user.click(dialog.getByRole('button', { name: 'Save and move' }));
    await waitFor(() => expect(dialog.getByRole('alert')).toHaveTextContent(/changed on the server/));
    expect(screen.getByText('Reload latest')).toBeInTheDocument();
  });
});
