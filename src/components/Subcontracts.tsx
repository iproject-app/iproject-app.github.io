import { formatMoney } from '../lib/format';
import { useTotals } from '../lib/projectTotals';
import { shortName, some } from '../lib/subcontracts';
import type { Project, ProjectData } from '../lib/types';
import { useTranslation } from '../i18n';
import { ProjectCard } from './ProjectCard';

interface Props {
  project: Project;
  parts: Project[];
  /** The project itself, for what is not in a subcontract. */
  itself: ProjectData | null;
  /** Without it, the person cannot add one. */
  onNew?: () => void;
}

/** What a project and its subcontracts add up to, and each of them. */
export function Subcontracts({ project, parts, itself, onNew }: Props) {
  const { t } = useTranslation();
  const totalsOf = useTotals([project, ...parts]);
  const totals = totalsOf([project.slug, ...parts.map((p) => p.slug)]);
  const tiles = totals
    ? [
        [t('parts.paid'), totals.paid],
        [t('parts.labor'), totals.labor],
        [t('parts.materials'), totals.materials],
        ...(some(totals.other) ? [[t('parts.other'), totals.other]] : []),
        [t('parts.bills'), totals.bills],
        [t('parts.contracts'), totals.contracts],
      ] as [string, number][]
    : [];
  return (
    <section aria-label={t('parts.title')} className="mt-6 flex flex-col gap-6">
      {totals ? (
        <dl className="grid grid-cols-2 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3 lg:grid-cols-6">
          {tiles.map(([label, amount]) => (
            <div key={label}>
              <dt className="text-sm text-slate-500">{label}</dt>
              <dd className="font-semibold tabular-nums text-slate-900">{formatMoney(amount)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-slate-500">{t(totals === false ? 'parts.notLoaded' : 'parts.adding')}</p>
      )}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {parts.map((part) => (
          <li key={part.slug}>
            <ProjectCard title={shortName(part.name, project.name)} to={`/projects/${part.slug}`} totals={totalsOf([part.slug])} />
          </li>
        ))}
        {itself && (itself.expenses.length > 0 || Boolean(itself.plannedLabor)) && (
          <li>
            <ProjectCard title={t('parts.itself')} to={`/projects/${project.slug}?own=1`} totals={totalsOf([project.slug])} />
          </li>
        )}
      </ul>
      {onNew && <button
        type="button"
        onClick={onNew}
        className="inline-flex h-10 w-fit items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700"
      >
        {t('parts.new')}
      </button>}
    </section>
  );
}
