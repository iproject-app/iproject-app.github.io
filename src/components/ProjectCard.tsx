import { Link } from 'react-router-dom';
import { formatDate, formatMoney } from '../lib/format';
import { some, type Totals } from '../lib/subcontracts';
import { useTranslation } from '../i18n';

interface Props {
  title: string;
  to: string;
  /** Null while it loads, `false` when it did not load. */
  totals: Totals | null | false;
  /** It has subcontracts. */
  group?: boolean;
}

/** A project with what was paid, on what, and what is still to pay. */
export function ProjectCard({ title, to, totals, group }: Props) {
  const { t } = useTranslation();
  return (
    <Link
      to={to}
      className="block h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:p-6"
    >
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      {totals ? <Amounts totals={totals} group={group} /> : (
        <p className="mt-2 text-sm text-slate-500">{t(totals === false ? 'parts.notLoaded' : 'parts.adding')}</p>
      )}
    </Link>
  );
}

function Amounts({ totals, group }: { totals: Totals; group?: boolean }) {
  const { t } = useTranslation();
  const { paid, labor, materials, outstanding, hasContract, last } = totals;
  const kinds = [
    ...(labor > 0.5 ? [[t('parts.labor'), labor] as const] : []),
    ...(materials > 0.5 ? [[t('parts.materials'), materials] as const] : []),
  ];
  const owed = some(outstanding);
  const settled = hasContract && !group && !owed;
  return (
    <>
      <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{formatMoney(paid)}</p>
      {kinds.length > 0 && (
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {kinds.map(([label, amount]) => (
            <div key={label}>
              <dt className="text-slate-500">{label}</dt>
              <dd className="font-medium tabular-nums text-slate-900">{formatMoney(amount)}</dd>
            </div>
          ))}
        </dl>
      )}
      {!kinds.length && last && <p className="mt-2 text-sm text-slate-500">{t('parts.last', { date: formatDate(last) })}</p>}
      {owed && <p className="mt-3 text-sm font-medium text-amber-800">{t('parts.owed', { amount: formatMoney(outstanding) })}</p>}
      {settled && <p className="mt-3 text-sm text-slate-500">{t('parts.settled')}</p>}
      {!kinds.length && !last && !owed && !settled && <p className="mt-2 text-sm text-slate-500">{t('parts.nothing')}</p>}
    </>
  );
}
