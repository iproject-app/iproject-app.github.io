import { useTranslation } from '../i18n';
import { isBill } from '../lib/bills';
import { formatDate, formatMoney } from '../lib/format';
import { byPayee, weeklyPayments } from '../lib/payees';
import type { Expense } from '../lib/types';

interface Props {
  /** Display name of the selected payee. */
  name: string;
  /** Entries that pass every active filter. */
  expenses: Expense[];
}

export function PayeeSummary({ name, expenses }: Props) {
  const { t } = useTranslation();
  const groups = byPayee(expenses);
  const total = groups.reduce((sum, g) => sum + g.total, 0);
  const payments = groups.reduce((sum, g) => sum + g.payments, 0);
  const dates = expenses.filter((e) => !isBill(e) && e.date).map((e) => e.date).sort();
  const weeks = weeklyPayments(expenses);
  const missed = weeks?.filter((w) => !w.paid) ?? [];

  const count =
    payments === 1 ? t('payee.onePayment') : t('payee.payments', { count: payments });
  const range =
    payments > 1
      ? t('payee.range', {
          from: formatDate(dates[0] ?? ''),
          to: formatDate(dates[dates.length - 1] ?? ''),
        })
      : dates[0]
        ? formatDate(dates[0])
        : '';

  return (
    <section
      aria-label={t('payee.paidTo', { name })}
      className="rounded-xl border border-slate-200 bg-white p-4 sm:px-6 sm:py-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-900">{name}</h2>
          <p className="text-sm text-slate-500">{range ? `${count}, ${range}` : count}</p>
        </div>
        <p className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900">
          {formatMoney(total)}
        </p>
      </div>

      {weeks && (
        <>
          <ol className="mt-4 flex gap-1 sm:gap-1.5" aria-label={t('payee.weeksLabel')}>
            {weeks.map((w) => (
              <li
                key={w.ending}
                title={`${formatDate(w.ending)}: ${w.paid ? formatMoney(w.total) : t('payee.notPaid')}`}
                className={`h-7 min-w-0 flex-1 rounded ${
                  w.paid ? 'bg-brand-600' : 'border-2 border-dashed border-amber-500'
                }`}
              >
                <span className="sr-only">
                  {formatDate(w.ending)}: {w.paid ? formatMoney(w.total) : t('payee.notPaid')}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-1.5 flex justify-between text-xs text-slate-500" aria-hidden="true">
            <span>{formatDate(weeks[0].ending)}</span>
            <span>{formatDate(weeks[weeks.length - 1].ending)}</span>
          </div>
          <p className={`mt-2 text-sm ${missed.length ? 'text-amber-800' : 'text-emerald-700'}`}>
            {missed.length === 0
              ? t('payee.noneMissed')
              : missed.length === 1
                ? t('payee.missedOne', { date: formatDate(missed[0].ending) })
                : t('payee.missedMany', {
                    dates: missed.map((w) => formatDate(w.ending)).join(', '),
                  })}
          </p>
        </>
      )}
    </section>
  );
}
