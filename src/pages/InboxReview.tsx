import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Banner } from '../components/Banner';
import { Field, fieldInputClass } from '../components/Field';
import { InboxQuestionBox } from '../components/InboxQuestionBox';
import { ProjectSelect } from '../components/ProjectSelect';
import { categorySuggestions, SUPPORTED_CURRENCIES } from '../lib/categories';
import {
  isReady,
  openable,
  useInbox,
  type Inbox,
  type InboxEdit,
  type InboxItem,
} from '../lib/inbox';
import { useProjects } from '../lib/projects';
import type { Project } from '../lib/types';
import { useFileUrl } from '../lib/useReceiptUrl';
import { useTranslation } from '../i18n';

const buttonClass =
  'inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:opacity-50';

export function InboxReview() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const inbox = useInbox();
  const { projects } = useProjects();
  const navigate = useNavigate();

  const items = openable(inbox.items);
  const index = items.findIndex((item) => item.id === id);
  const item = items[index];
  const go = (target: InboxItem | undefined) =>
    navigate(target ? `/inbox/${target.id}` : '/inbox', { replace: true });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 pb-32 sm:px-6 lg:py-8">
      <div className="mb-4 flex items-center gap-2 lg:mb-6">
        <Link
          to="/inbox"
          className="mr-auto inline-flex h-11 items-center text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          {t('review.back')}
        </Link>
        {item && (
          <>
            <span className="whitespace-nowrap text-sm tabular-nums text-slate-500">
              {t('review.position', { index: index + 1, count: items.length })}
            </span>
            <button
              type="button"
              className={buttonClass}
              disabled={index === 0}
              onClick={() => go(items[index - 1])}
            >
              {t('review.previous')}
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={index === items.length - 1}
              onClick={() => go(items[index + 1])}
            >
              {t('review.next')}
            </button>
          </>
        )}
      </div>
      {item ? (
        <Review
          key={item.id}
          item={item}
          inbox={inbox}
          projects={projects ?? []}
          hasOthers={items.length > 1}
          onDone={() => go(items[index + 1] ?? items[index - 1])}
        />
      ) : (
        <Banner>{t(inbox.loading ? 'inbox.loading' : 'review.gone')}</Banner>
      )}
    </div>
  );
}

interface ReviewProps {
  item: InboxItem;
  inbox: Inbox;
  projects: Project[];
  hasOthers: boolean;
  onDone: () => void;
}

type TextField = 'payee' | 'payer' | 'date' | 'category' | 'description' | 'currency';
type Draft = Partial<Record<TextField | 'amount', string>>;

function Review({ item, inbox, projects, hasOthers, onDone }: ReviewProps) {
  const { t } = useTranslation();
  // Only what has been typed and not yet stored. Everything else shown comes
  // from the server, so an answered question can change a field.
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const { fields } = item;
  const missing = item.questions.flatMap((q) => (q.type === 'missing' ? q.fields : []));

  const shown = (name: keyof Draft): string => {
    const typed = draft[name];
    if (typed !== undefined) return typed;
    return name === 'amount' ? String(fields.amount ?? '') : fields[name];
  };

  const store = async (pending: Draft, extra: InboxEdit = {}) => {
    const typed: Draft = Object.fromEntries(
      Object.entries(pending).filter(([, value]) => value !== undefined),
    );
    const { amount, ...text } = typed;
    const edited: InboxEdit['fields'] = { ...text };
    if (amount !== undefined) {
      edited.amount = amount.trim() === '' ? null : Number(amount);
    }
    const result = await inbox.edit(item.id, {
      ...extra,
      ...(Object.keys(typed).length ? { fields: edited } : {}),
    });
    if (result) {
      // Keep anything typed again while this was on its way.
      setDraft((now) =>
        Object.fromEntries(
          Object.entries(now).filter(
            ([name, value]) => typed[name as keyof Draft] !== value,
          ),
        ),
      );
    }
    return result;
  };

  const storeField = (name: keyof Draft) => {
    const typed = draft[name];
    if (typed === undefined) return;
    const unchanged =
      name === 'amount' ? Number(typed) === fields.amount && typed !== '' : typed === fields[name];
    if (unchanged) setDraft((now) => ({ ...now, [name]: undefined }));
    else void store({ [name]: typed });
  };

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    await action();
    setBusy(false);
  };

  const save = () =>
    run(async () => {
      const typed = Object.values(draft).some((value) => value !== undefined);
      const latest = typed ? await store(draft) : item;
      if (!latest || !isReady(latest) || !latest.projectSlug) return;
      const saved = await inbox.save([{ id: latest.id, projectSlug: latest.projectSlug }]);
      if (saved.length) onDone();
    });

  const discard = () =>
    run(async () => {
      if (await inbox.discard(item.id)) onDone();
    });

  const input = (name: keyof Draft, type = 'text') => ({
    type,
    value: shown(name),
    onChange: (event: { target: { value: string } }) =>
      setDraft((now) => ({ ...now, [name]: event.target.value })),
    onBlur: () => storeField(name),
    className: `${fieldInputClass} ${
      missing.some((field) => field === name) ? 'border-amber-500 bg-amber-50' : ''
    }`,
  });

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto_1fr] lg:gap-x-10">
      <div className="lg:col-start-2 lg:row-start-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 [overflow-wrap:anywhere]">
          {fields.payee || (item.status === 'failed' ? item.originalName : t('inbox.noPayee'))}
        </h1>
        {isReady(item) && <p className="mt-0.5 text-sm text-emerald-700">{t('review.ready')}</p>}
      </div>

      <div className="empty:hidden lg:col-start-2 lg:row-start-2">
        <InboxQuestionBox
          item={item}
          projects={projects}
          busy={busy}
          onEdit={(edit) => void run(() => store(draft, edit))}
          onDiscard={() => void discard()}
          onRetry={() =>
            void run(async () => {
              await inbox.retry(item.id);
              onDone();
            })
          }
        />
      </div>

      <div className="lg:sticky lg:top-24 lg:col-start-1 lg:row-span-4 lg:row-start-1">
        <ReceiptImage item={item} />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:col-start-2 lg:row-start-3">
        <Field label={t('review.paidTo')} className="col-span-2">
          <input {...input('payee')} />
        </Field>
        <Field label={t('fields.amount')}>
          <input {...input('amount', 'number')} inputMode="decimal" step="0.01" />
        </Field>
        <Field label={t('fields.date')}>
          <input {...input('date', 'date')} />
        </Field>
        <Field label={t('review.paidBy')}>
          <input {...input('payer')} />
        </Field>
        <Field label={t('fields.category')}>
          <input {...input('category')} list="inbox-categories" />
        </Field>
        <datalist id="inbox-categories">
          {categorySuggestions().map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
        <Field label={t('review.project')}>
          <ProjectSelect
            projects={projects}
            value={item.projectSlug}
            onChange={(projectSlug) => void store({}, { projectSlug })}
          />
        </Field>
        <Field label={t('fields.currency')}>
          <select {...input('currency')}>
            {SUPPORTED_CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('fields.description')} className="col-span-2">
          <input {...input('description')} />
        </Field>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:col-start-2 lg:row-start-4 lg:border-0 lg:bg-transparent lg:p-0">
        <button
          type="button"
          disabled={busy || !isReady(item)}
          onClick={() => void save()}
          className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-500 lg:flex-none"
        >
          {t(hasOthers ? 'review.saveNext' : 'review.save')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void discard()}
          className="inline-flex h-11 items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
        >
          {t('review.discard')}
        </button>
      </div>
    </div>
  );
}

function ReceiptImage({ item }: { item: InboxItem }) {
  const { t } = useTranslation();
  const { url, error } = useFileUrl(`/api/inbox/${item.id}/file`);
  return (
    <div className="flex min-h-40 items-center justify-center rounded-2xl bg-slate-200/70 p-4 lg:p-8">
      {error && (
        <p role="alert" className="text-sm text-rose-800">
          {t('receipt.viewError')}
        </p>
      )}
      {!url && !error && <p className="text-sm text-slate-600">{t('receipt.viewing')}</p>}
      {url && (
        <a href={url} target="_blank" rel="noreferrer" className="flex justify-center">
          {item.isPdf ? (
            <span className={buttonClass}>{t('review.openPdf')}</span>
          ) : (
            <img
              src={url}
              alt={t('review.receiptAlt', { payee: item.fields.payee || item.originalName })}
              className="max-h-[70vh] max-w-full rounded bg-white object-contain shadow-md lg:max-h-[calc(100vh-12rem)]"
            />
          )}
        </a>
      )}
    </div>
  );
}
