import { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../i18n';
import { formatMoney } from '../lib/format';
import type { PayeeTotal } from '../lib/payees';

interface Props {
  /** Selected payee, '' for everyone, '__unknown' for entries with no payee. */
  value: string;
  payees: PayeeTotal[];
  onChange: (next: string) => void;
}

const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function PayeePicker({ value, payees, onChange }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const nameOf = (payee: string) => payee || t('summary.unknownPayer');
  const countOf = (p: PayeeTotal) => {
    if (p.payments === 1) return t('payee.onePayment');
    if (p.payments > 1) return t('payee.payments', { count: p.payments });
    return p.bills === 1 ? t('payee.oneBill') : t('payee.bills', { count: p.bills });
  };
  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
    setQuery('');
    trigger.current?.focus();
  };

  const matches = payees.filter((p) => fold(nameOf(p.payee)).includes(fold(query.trim())));
  const selectedName = value === '__unknown' ? nameOf('') : value;

  return (
    <div
      ref={root}
      className="sm:relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-8 max-w-[16rem] items-center gap-1.5 rounded-full border px-3 text-xs font-medium shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
          value
            ? 'border-brand-600 bg-brand-50 text-brand-900'
            : 'border-slate-300 bg-white text-slate-800'
        }`}
      >
        <span className="truncate">
          {value ? t('payee.paidTo', { name: selectedName }) : t('payee.paidToAnyone')}
        </span>
        <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="m2 3.5 3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-2 sm:right-auto sm:w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t('payee.find')}
            placeholder={t('payee.find')}
            className="h-10 w-full rounded-lg border border-slate-300 px-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 sm:text-sm"
          />
          <ul className="mt-1.5 max-h-72 overflow-y-auto">
            {matches.map((p) => (
              <li key={p.payee || '__unknown'}>
                <button
                  type="button"
                  aria-pressed={value === (p.payee || '__unknown')}
                  onClick={() => choose(p.payee || '__unknown')}
                  className="flex w-full items-start justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-slate-900">{nameOf(p.payee)}</span>
                    <span className="block text-xs text-slate-500">{countOf(p)}</span>
                  </span>
                  <span className="whitespace-nowrap tabular-nums text-slate-900">
                    {formatMoney(p.total)}
                  </span>
                </button>
              </li>
            ))}
            {matches.length === 0 && (
              <li className="px-2.5 py-3 text-sm text-slate-500">{t('payee.noMatch')}</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
