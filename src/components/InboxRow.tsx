import { Link } from 'react-router-dom';
import type { InboxItem } from '../lib/inbox';
import { amountText, fullDate, issueText } from '../lib/inboxText';
import type { Project } from '../lib/types';
import { useFileUrl } from '../lib/useReceiptUrl';
import { useTranslation } from '../i18n';
import { CategoryBadge } from './CategoryBadge';
import { ProjectSelect } from './ProjectSelect';
import { WarningIcon } from './WarningIcon';

interface Props {
  item: InboxItem;
  projects: Project[];
  onProject: (slug: string) => void;
}

export function InboxRow({ item, projects, onProject }: Props) {
  const { t } = useTranslation();
  const { fields } = item;
  const issue = issueText(item, t);
  const failed = item.status === 'failed';
  const payee = fields.payee || (failed ? item.originalName : '') || t('inbox.noPayee');
  const amount = failed && fields.amount === null ? '' : amountText(item, t);

  return (
    <li className="relative grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 px-4 py-3.5 transition hover:bg-slate-50 sm:grid-cols-[2.75rem_minmax(0,1fr)_7rem_11rem_8rem] sm:items-center sm:gap-x-4">
      <Link
        to={`/inbox/${item.id}`}
        aria-label={t('inbox.open', { payee, amount })}
        className="absolute inset-0 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500"
      />
      <Thumbnail item={item} />
      <div className="min-w-0">
        <p className="text-slate-900 sm:flex sm:items-baseline sm:gap-2">
          <span className="block truncate font-semibold">{payee}</span>
          {!failed && (
            <span className="block whitespace-nowrap text-sm text-slate-500">
              {fields.date ? fullDate(fields.date) : t('inbox.noDate')}
            </span>
          )}
        </p>
        {issue ? (
          <p className="flex gap-1.5 text-sm text-amber-800">
            <WarningIcon />
            <span>{issue}</span>
          </p>
        ) : (
          <p className="text-sm text-slate-500 sm:truncate">{fields.description}</p>
        )}
      </div>
      <div className="hidden sm:block">
        {fields.category && <CategoryBadge category={fields.category} />}
      </div>
      <div className="relative order-last col-start-2 col-end-4 sm:order-none sm:col-auto">
        {!failed && (
          <ProjectSelect
            projects={projects}
            value={item.projectSlug}
            onChange={onProject}
            label={t('inbox.projectFor', { payee })}
          />
        )}
      </div>
      <p className="text-right font-semibold tabular-nums text-slate-900">
        {amount}
        {fields.kind === 'bill' && !issue && (
          <span className="block text-xs font-medium text-amber-800">{t('inbox.bill')}</span>
        )}
      </p>
    </li>
  );
}

function Thumbnail({ item }: { item: InboxItem }) {
  const { url } = useFileUrl(item.isPdf ? undefined : `/api/inbox/${item.id}/file`);
  return (
    <div className="flex h-14 w-11 items-center justify-center overflow-hidden rounded border border-slate-300 bg-white text-xs font-semibold text-slate-500">
      {item.isPdf && 'PDF'}
      {url && <img src={url} alt="" className="h-full w-full object-cover object-top" />}
    </div>
  );
}

export function ReadingRow({ name }: { name: string }) {
  return (
    <li className="flex items-center gap-4 px-4 py-3.5">
      <div className="h-14 w-11 shrink-0 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
      <div className="min-w-0 flex-1">
        <div className="h-2.5 w-52 max-w-[60%] animate-pulse rounded-full bg-slate-200 motion-reduce:animate-none" />
        <p className="mt-2 truncate text-sm text-slate-500">{name}</p>
      </div>
    </li>
  );
}
