import { useAuth0 } from '@auth0/auth0-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { requiresReload, saveErrorKind } from '../lib/saveErrors';
import { useProjectData } from '../lib/projectData';
import { ApiError, useApi } from '../lib/api';
import { useInbox } from '../lib/inbox';
import { reviewsPath, type Review } from '../lib/reviews';
import { moveRefusal } from '../lib/move';
import { useCreateProject, useDeleteProject, useMoveEntry, useRenameProject, useSetPartOf } from '../lib/projectAdmin';
import { mayChange, roleIn } from '../lib/people';
import { useProjects } from '../lib/projects';
import { knowsParts, parentOf, partsOf, shortName } from '../lib/subcontracts';
import { totalOutstanding } from '../lib/bills';
import { byPayee } from '../lib/payees';
import { useTranslation } from '../i18n';
import { AddExpenseForm } from '../components/AddExpenseForm';
import { Banner } from '../components/Banner';
import { CreateProjectModal } from '../components/CreateProjectModal';
import { ExpenseDetailModal } from '../components/ExpenseDetailModal';
import { ExpenseList } from '../components/ExpenseList';
import {
  applyFilters,
  FilterBar,
  initialFilters,
  type ExpenseFilters,
} from '../components/FilterChips';
import { PayeeSummary } from '../components/PayeeSummary';
import { OutstandingPill } from '../components/OutstandingPill';
import { Subcontracts } from '../components/Subcontracts';
import { SettingsModal } from '../components/SettingsModal';
import { SummaryTiles } from '../components/SummaryTiles';
import type { Expense, ProjectData } from '../lib/types';

/** Distinct payers and categories present on a project's expenses, for the
 *  filter dropdowns. Sorted to keep the UI stable across re-renders. */
function distinctValues(expenses: Expense[]): {
  payers: string[];
  categories: string[];
} {
  const payers = new Set<string>();
  const categories = new Set<string>();
  for (const e of expenses) {
    payers.add(e.payer ?? '');
    categories.add(e.category ?? '');
  }
  return {
    payers: [...payers].sort((a, b) => (a || '').localeCompare(b || '')),
    categories: [...categories]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b)),
  };
}

export function ProjectView() {
  const { slug } = useParams<{ slug: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { loginWithRedirect } = useAuth0();
  const {
    data, loading, error, saving, saveError, save, refetch,
    getRevision, setRevision, assertWritable, recordFailure, reviewed, evict,
  } = useProjectData(slug);
  const api = useApi();
  const { refresh: refreshInbox } = useInbox();
  const renameProject = useRenameProject();
  const deleteProject = useDeleteProject();
  const createProject = useCreateProject();
  const moveEntry = useMoveEntry();
  const setPartOf = useSetPartOf();
  const { projects, loading: listing, placed } = useProjects();
  const [query] = useSearchParams();
  const [newPart, setNewPart] = useState(false);
  const known = projects ?? [];
  const project = known.find((p) => p.slug === slug);
  const role = roleIn(projects, slug);
  const parts = slug ? partsOf(known, slug) : [];
  const parent = slug ? parentOf(known, slug) : undefined;
  // A project with subcontracts shows those. Its own entries have an address too.
  const split = project && parts.length > 0 && !query.has('own') ? project : null;
  const up = parent ?? (parts.length > 0 && !split ? project : undefined);
  const location = useLocation();
  const [editing, setEditing] = useState<Expense | null>(null);
  const [filters, setFilters] = useState<ExpenseFilters>(initialFilters);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // An entry that was moved here opens once its project is loaded.
  const arrived = (location.state as { entry?: string } | null)?.entry;
  useEffect(() => {
    if (!arrived || !data || data.slug !== slug) return;
    setFilters(initialFilters);
    setEditing(data.expenses.find((e) => e.id === arrived) ?? null);
    navigate(location.pathname, { replace: true });
  }, [arrived, data, slug, navigate, location.pathname]);

  const saveWithFeedback = async (next: ProjectData) => {
    try {
      await save(next);
    } catch (error) {
      if (requiresReload(saveErrorKind(error))) {
        setEditing(null);
        setSettingsOpen(false);
      }
      throw error;
    }
  };

  const entriesLabel = data
    ? t(
        data.expenses.length === 1
          ? 'project.entriesCountSingular'
          : 'project.entriesCountPlural',
        { count: data.expenses.length },
      )
    : '';

  const outstanding = data ? totalOutstanding(data.expenses) : 0;
  const { payers, categories } = useMemo(
    () => distinctValues(data?.expenses ?? []),
    [data?.expenses],
  );
  const payees = useMemo(() => byPayee(data?.expenses ?? []), [data?.expenses]);
  const visibleExpenses = useMemo(
    () => (data ? applyFilters(data.expenses, filters) : []),
    [data, filters],
  );

  const setPayerFilter = (next: string) =>
    setFilters((f) => ({ ...f, payer: next }));

  const shown = !loading && !listing && !split && data;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex items-start justify-between gap-3">
        <Link
          to={up ? `/projects/${up.slug}` : '/'}
          className="inline-flex items-center text-sm text-slate-500 hover:text-slate-800"
        >
          {up ? `← ${up.name}` : t('project.backToList')}
        </Link>
        {data && !listing && mayChange(role) && (
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label={t('settings.title')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600 shadow-sm transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            <GearIcon />
          </button>
        )}
      </div>

      <header className="mt-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            {(parent && data ? shortName(data.name, parent.name) : data?.name) ?? slug}
          </h1>
          {data && !split && outstanding > 0 && <OutstandingPill amount={outstanding} />}
        </div>
        {data && !split && (
          <p className="text-xs uppercase tracking-wide text-slate-500">
            {data.slug} · {entriesLabel}
          </p>
        )}
      </header>

      {split && (
        <>
          <Subcontracts project={split} parts={parts} itself={data} onNew={role === 'owner' ? () => setNewPart(true) : undefined} />
          <CreateProjectModal
            open={newPart}
            partOf={split.slug}
            onClose={() => setNewPart(false)}
            onCreated={(created) => {
              setNewPart(false);
              navigate(`/projects/${created.slug}`);
            }}
          />
        </>
      )}

      {shown && (data.expenses.length > 0 || data.plannedLabor) && (
        <section className="mt-6">
          <SummaryTiles
            expenses={data.expenses}
            plannedLabor={data.plannedLabor}
            contractData={data}
            selectedPayer={filters.payer}
            onPayerSelect={setPayerFilter}
          />
        </section>
      )}

      {shown && mayChange(role) && (
        <section className="mt-6">
          <AddExpenseForm data={data} saving={saving} onAdd={saveWithFeedback} />
        </section>
      )}

      {saveError && (
        <section className="mt-6">
          <Banner variant="error">
            <p>{t(`save.${saveError}`)}</p>
            {requiresReload(saveError) && (
              <button type="button" className="mt-3 font-medium underline" onClick={() => {
                if (window.confirm(t('save.discardWarning'))) {
                  setEditing(null);
                  setSettingsOpen(false);
                  void refetch();
                }
              }}>{t('save.reload')}</button>
            )}
            {saveError === 'unauthorized' && (
              <button type="button" className="mt-3 font-medium underline" onClick={() => {
                if (window.confirm(t('save.loginWarning'))) {
                  void loginWithRedirect({ appState: { returnTo: window.location.pathname } });
                }
              }}>{t('save.login')}</button>
            )}
          </Banner>
        </section>
      )}

      <section className="mt-6 flex flex-col gap-4">
        {shown && data.expenses.length > 0 && (
          <FilterBar
            value={filters}
            onChange={setFilters}
            payers={payers}
            payees={payees}
            categories={categories}
          />
        )}

        {shown && filters.payee && (
          <PayeeSummary
            name={filters.payee === '__unknown' ? t('summary.unknownPayer') : filters.payee}
            expenses={visibleExpenses}
          />
        )}

        {(loading || listing) && <Banner>{t('project.loading')}</Banner>}
        {!loading && error && (
          <Banner variant="error">
            <p className="font-medium">{t('project.errorLoading')}</p>
            <p className="mt-1 break-words text-rose-700/90">{error}</p>
          </Banner>
        )}
        {shown && data.expenses.length === 0 && (
          <Banner>{t('project.noEntries')}</Banner>
        )}
        {shown && data.expenses.length > 0 && (
          <ExpenseList expenses={visibleExpenses} onRowClick={setEditing} />
        )}
      </section>

      {data && (
        <ExpenseDetailModal
          expense={editing}
          data={data}
          saving={saving}
          onSave={saveWithFeedback}
          onClose={() => setEditing(null)}
          readOnly={!mayChange(role)}
          review={data.reviews && !listing ? {
            asked: role !== 'owner',
            onAnswer: async (answer) => {
              reviewed(await api<Review>(reviewsPath(data.slug), { method: 'POST', body: answer }));
              void refreshInbox();
            },
          } : undefined}
          move={{
            create: async (name) => (await createProject(name)).slug,
            run: async (id, to) => {
              try {
                assertWritable();
                await moveEntry(data.slug, id, to, getRevision());
              } catch (error) {
                if (error instanceof ApiError && moveRefusal(error.status, error.body) === 'stale') {
                  recordFailure(error);
                }
                throw error;
              }
              setEditing(null);
              navigate(`/projects/${to}`, { state: { entry: id } });
            },
          }}
        />
      )}

      {data && (
        <SettingsModal
          open={settingsOpen}
          data={data}
          saving={saving}
          onSave={saveWithFeedback}
          onRename={role !== 'owner' ? undefined : async (name, next) => {
            if (!data) return;
            try {
              assertWritable();
              const expectedRevision = getRevision();
              const renamed = await renameProject(data.slug, name, expectedRevision);
              // An unversioned rename cannot authorize a stale full-body save.
              if (expectedRevision !== undefined) setRevision(renamed.revision);
            } catch (error) {
              recordFailure(error, next);
              if (requiresReload(saveErrorKind(error))) setSettingsOpen(false);
              throw error; // Settings must not continue to its data POST.
            }
          }}
          onDelete={role !== 'owner' ? undefined : async () => {
            if (!data) return;
            await deleteProject(data.slug);
            evict();
            setSettingsOpen(false);
            navigate('/');
          }}
          projects={project?.role === 'owner' && knowsParts(known) ? known : undefined}
          onPartOf={async (which, to) => {
            await setPartOf(which, to);
            placed(which, to);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}

function GearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path
        d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.02 1.55V21a2 2 0 1 1-4 0v-.08a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1.02H3a2 2 0 1 1 0-4h.08A1.7 1.7 0 0 0 4.65 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.02-1.55V3a2 2 0 1 1 4 0v.08a1.7 1.7 0 0 0 1.02 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9V9c.36.69.99 1.11 1.55 1.11H21a2 2 0 1 1 0 4h-.08a1.7 1.7 0 0 0-1.55 1.02z"
      />
    </svg>
  );
}
