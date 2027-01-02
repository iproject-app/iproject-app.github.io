import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InboxNotice } from '../components/InboxNotice';
import { InboxProvider } from '../lib/InboxProvider';
import type { InboxItem, InboxQuestion } from '../lib/inbox';
import { http, HttpResponse, makeServer } from '../test/msw';
import { renderWithProviders } from '../test/helpers';
import { Inbox } from './Inbox';
import { InboxReview } from './InboxReview';

vi.mock('@auth0/auth0-react', () => {
  const ctx = {
    isAuthenticated: true,
    user: { sub: 'auth0|ana' },
    getAccessTokenSilently: async () => 'fake-token',
  };
  return { useAuth0: () => ctx };
});

const item = (id: string, over: Partial<InboxItem> = {}): InboxItem => ({
  id,
  status: 'waiting',
  originalName: `${id}.jpg`,
  isPdf: true,
  createdAt: '2026-12-31T12:00:00Z',
  projectSlug: 'back-wall',
  transactionId: null,
  questions: [],
  ...over,
  fields: {
    payee: `Payee ${id}`, payer: '', amount: 100, date: '2026-10-16', currency: 'BRL',
    category: 'Labor', description: '', kind: 'expense', ...over.fields,
  },
});

const server = makeServer(
  http.get('*/api/projects', () =>
    HttpResponse.json({ projects: [{ slug: 'back-wall', name: 'Back Wall', expenseCount: 1, total: 1 }] }),
  ),
  http.get('*/api/inbox/:id/file', () => new HttpResponse('%PDF-')),
);

beforeAll(() => {
  URL.createObjectURL = () => 'blob:receipt';
  URL.revokeObjectURL = () => undefined;
  server.listen({ onUnhandledRequest: 'error' });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const show = (items: InboxItem[], route = '/inbox', language: 'en' | 'pt' = 'en') => {
  server.use(http.get('*/api/inbox', () => HttpResponse.json({ items })));
  return renderWithProviders(
    <InboxProvider>
      <Routes>
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/inbox/:id" element={<InboxReview />} />
      </Routes>
      <InboxNotice />
    </InboxProvider>,
    { route, language },
  );
};

const match = {
  id: 'e1',  projectSlug: 'back-wall', projectName: 'Back Wall', inboxId: null, payee: 'X',
  date: '2026-10-16', amount: 100, currency: 'BRL', transactionId: '',
};
const questions: [string, InboxQuestion][] = [
  ['Already entered in Back Wall on Oct 16', { type: 'duplicate', certain: true, reason: 'id', match }],
  ['May already be entered in Back Wall on Oct 16', { type: 'duplicate', certain: false, reason: 'noId', match }],
  ['Another copy is in the inbox', { type: 'duplicate', certain: true, reason: 'file', match: { ...match, inboxId: 'z' } }],
  ['Missing: amount, date', { type: 'missing', fields: ['amount', 'date'] }],
  ['Date could be Dec 1 or Jan 12', { type: 'date', text: '01/12/2026', options: ['2026-12-01', '2026-01-12'] }],
  ['This is a quote, not proof of payment', { type: 'paid', documentType: 'quote', itemsTotal: null }],
  ["The items don't add up to the total", { type: 'paid', documentType: 'payment', itemsTotal: 90 }],
];

describe('Inbox', () => {
  it.each(questions)('explains why a receipt needs a look: %s', async (text, question) => {
    show([item('a', { questions: [question] })]);
    const group = await screen.findByRole('region', { name: 'Needs a look' });
    expect(within(group).getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Save/ })).not.toBeInTheDocument();
  });

  it('says so when some receipts of a batch were not saved', async () => {
    show([item('a'), item('b')]);
    server.use(
      http.post('*/api/inbox/save', () =>
        HttpResponse.json({ results: [{ id: 'a', saved: true }, { id: 'b', error: 'needs_look' }] }),
      ),
    );
    await userEvent.click(await screen.findByRole('button', { name: /Save 2 ready/ }));
    expect(await screen.findByText('Receipt saved. 1 still need a look')).toBeInTheDocument();
  });

  it('keeps the receipts on screen when a save does not go through', async () => {
    show([item('a')]);
    server.use(http.post('*/api/inbox/save', () => HttpResponse.error()));
    await userEvent.click(await screen.findByRole('button', { name: /Save 1 ready/ }));
    expect(await screen.findByText(/That didn't go through/)).toBeInTheDocument();
    expect(screen.getByText('Payee a')).toBeInTheDocument();
  });

  it('undoes the last saved receipt first', async () => {
    show([item('bill'), item('payment')]);
    const restored: string[] = [];
    server.use(
      http.post('*/api/inbox/save', () =>
        HttpResponse.json({ results: ['bill', 'payment'].map((id) => ({ id, saved: true })) }),
      ),
      http.post('*/api/inbox/:id/restore', ({ params }) => {
        restored.push(String(params.id));
        return HttpResponse.json(item(String(params.id)));
      }),
    );
    await userEvent.click(await screen.findByRole('button', { name: /Save 2 ready/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(restored).toEqual(['payment', 'bill']));
  });

  it('lists a receipt as being read while it is compared with earlier ones', async () => {
    show([item('a', { questions: [{ type: 'checking' }] })]);
    const group = await screen.findByRole('region', { name: 'Reading' });
    expect(within(group).getByText('Payee a')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Needs a look' })).not.toBeInTheDocument();
  });

  it('leaves out the total when receipts are in different currencies', async () => {
    const usd = item('b');
    usd.fields.currency = 'USD';
    show([item('a'), usd]);
    expect(await screen.findByRole('button', { name: 'Save 2 ready' })).toBeInTheDocument();
  });

  it('sends one request per file and keeps the one that failed for another try', async () => {
    const view = show([]);
    const names: string[] = [];
    let refuse = true;
    server.use(
      http.post('*/api/inbox', async ({ request }) => {
        const { originalName } = (await request.json()) as { originalName: string };
        names.push(originalName);
        if (originalName === 'b.pdf' && refuse) return HttpResponse.error();
        return HttpResponse.json(item(originalName), { status: 202 });
      }),
    );
    await screen.findByText('Everything is sorted');
    const input = view.container.querySelector('input[type=file]')!;
    const pdf = (name: string) => new File(['%PDF-'], name, { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: ['a.pdf', 'b.pdf', 'c.pdf'].map(pdf) } });
    expect(await screen.findByText(/b\.pdf wasn't sent/)).toBeInTheDocument();
    await waitFor(() => expect(names).toEqual(['a.pdf', 'b.pdf', 'c.pdf']));
    refuse = false;
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText(/wasn't sent/)).not.toBeInTheDocument());
    expect(await screen.findByText('Payee b.pdf')).toBeInTheDocument();
  });

  it('shows the inbox in Portuguese', async () => {
    show([item('a')], '/inbox', 'pt');
    expect(await screen.findByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Salvar 1 pronto/ })).toBeInTheDocument();
  });
});

describe('InboxReview', () => {
  it('sends which payment is a separate one', async () => {
    const twice = item('a', {
      questions: [{ type: 'duplicate', certain: false, reason: 'noId', match }],
    });
    show([twice], '/inbox/a');
    let sent: unknown;
    server.use(
      http.post('*/api/inbox/a', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(item('a'));
      }),
    );
    await userEvent.click(await screen.findByRole('button', { name: /Keep both/ }));
    await waitFor(() => expect(sent).toEqual({ answers: { separate: 'e1' } }));
  });

  it('cannot be saved while earlier receipts are being compared', async () => {
    show([item('a', { questions: [{ type: 'checking' }] })], '/inbox/a');
    expect(await screen.findByText(/Comparing with earlier receipts/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('offers another try for a receipt that could not be read', async () => {
    const failed = item('a', { status: 'failed' });
    failed.fields.payee = '';
    show([failed], '/inbox/a');
    let retried = false;
    server.use(
      http.post('*/api/inbox/a/retry', () => {
        retried = true;
        return HttpResponse.json({ ...failed, status: 'reading' });
      }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(retried).toBe(true));
  });

  it('does not save when an edit raises a new question', async () => {
    const before = item('a');
    const after = item('a', { questions: [{ type: 'missing', fields: ['amount'] }] });
    after.fields.amount = null;
    let current = before;
    let saves = 0;
    show([before], '/inbox/a');
    server.use(
      http.get('*/api/inbox', () => HttpResponse.json({ items: [current] })),
      http.post('*/api/inbox/a', () => {
        current = after;
        return HttpResponse.json(after);
      }),
      http.post('*/api/inbox/save', () => {
        saves += 1;
        return HttpResponse.json({ results: [] });
      }),
    );
    await userEvent.clear(await screen.findByLabelText('Amount'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Some details are missing')).toBeInTheDocument();
    expect(saves).toBe(0);
  });

  it('says when a receipt has left the inbox', async () => {
    show([item('a')], '/inbox/gone');
    expect(await screen.findByText('This receipt is no longer in the inbox.')).toBeInTheDocument();
  });
});
