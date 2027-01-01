import type { ReactNode } from 'react';
import type { InboxEdit, InboxItem } from '../lib/inbox';
import { fieldNames, fullDate } from '../lib/inboxText';
import { formatMoney } from '../lib/format';
import type { Project } from '../lib/types';
import { useTranslation } from '../i18n';
import { ProjectSelect } from './ProjectSelect';

interface Props {
  item: InboxItem;
  projects: Project[];
  busy: boolean;
  onEdit: (edit: InboxEdit) => void;
  onDiscard: () => void;
  onRetry: () => void;
}

/** The first thing that has to be settled before a receipt can be saved. */
export function InboxQuestionBox({ item, projects, busy, onEdit, onDiscard, onRetry }: Props) {
  const { t } = useTranslation();
  const [question] = item.questions;
  const { fields } = item;

  if (item.status === 'failed') {
    return (
      <Box title={t('ask.failedTitle')} body={t('ask.failedBody')}>
        <Option label={t('upload.retry')} disabled={busy} onClick={onRetry} />
      </Box>
    );
  }
  if (!question) return null;

  switch (question.type) {
    case 'duplicate': {
      const { match, certain } = question;
      const other = match.inboxId
        ? t('ask.otherReceipt')
        : t('ask.inProject', { project: match.projectName ?? '' });
      const title = !certain
        ? t('ask.maybeTitle')
        : t(match.inboxId ? 'ask.copyTitle' : 'ask.enteredTitle');
      const body = t(`ask.reason.${question.reason}`);
      const money = (amount: number | null, currency: string) =>
        amount === null ? '' : formatMoney(amount, currency);
      const ending = (id: string | null) =>
        id ? t('ask.endsIn', { end: id.slice(-4) }) : t('ask.noneShown');
      const rows = [
        [t('review.paidTo'), fields.payee, match.payee],
        [t('fields.date'), fullDate(fields.date), fullDate(match.date)],
        [
          t('fields.amount'),
          money(fields.amount, fields.currency),
          money(match.amount, match.currency),
        ],
        [t('ask.transactionId'), ending(item.transactionId), ending(match.transactionId)],
      ];
      return (
        <Box title={title} body={body}>
          <table className="w-full overflow-hidden rounded-lg bg-white text-left text-sm text-slate-900">
            <thead>
              <tr className="border-b border-amber-100">
                <td />
                <th className="px-2 py-2 font-semibold">{t('ask.thisReceipt')}</th>
                <th className="px-2 py-2 font-semibold">{other}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, mine, theirs]) => (
                <tr key={label} className="border-b border-amber-100 align-top last:border-0">
                  <th className="px-2 py-2 font-normal text-slate-600">{label}</th>
                  <td className="px-2 py-2 [overflow-wrap:anywhere]">{mine}</td>
                  <td className="px-2 py-2 [overflow-wrap:anywhere]">{theirs}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Option
            label={t('ask.discardCopy')}
            hint={t('ask.discardCopyHint')}
            disabled={busy}
            onClick={onDiscard}
          />
          <Option
            label={t('ask.keepBoth')}
            hint={t('ask.keepBothHint')}
            disabled={busy}
            onClick={() => onEdit({ answers: { separate: match.id } })}
          />
        </Box>
      );
    }
    case 'missing':
      return (
        <Box
          title={t('ask.missingTitle')}
          body={t('ask.missingBody', { fields: fieldNames(question.fields, t) })}
        />
      );
    case 'date':
      return (
        <Box title={t('ask.dateTitle')} body={t('ask.dateBody', { text: question.text })}>
          {question.options.map((date) => (
            <Option
              key={date}
              label={fullDate(date)}
              disabled={busy}
              onClick={() => onEdit({ answers: { date } })}
            />
          ))}
        </Box>
      );
    case 'paid': {
      const reasons = [
        question.documentType !== 'payment' && `${t(`issue.${question.documentType}`)}.`,
        question.itemsTotal !== null &&
          t('ask.itemsBody', {
            items: formatMoney(question.itemsTotal, fields.currency),
            total: formatMoney(fields.amount ?? 0, fields.currency),
          }),
      ].filter(Boolean);
      return (
        <Box title={t('ask.paidTitle')} body={reasons.join(' ')}>
          <Option
            label={t('ask.paidYes')}
            disabled={busy}
            onClick={() => onEdit({ answers: { paid: 'payment' } })}
          />
          <Option
            label={t('ask.paidNo')}
            hint={t('ask.paidNoHint')}
            disabled={busy}
            onClick={() => onEdit({ answers: { paid: 'bill' } })}
          />
        </Box>
      );
    }
    case 'checking':
      return (
        <p role="status" className="rounded-xl bg-slate-100 p-4 text-sm text-slate-700">
          {t('ask.checkingBody')}
        </p>
      );
    case 'project':
      return (
        <Box
          title={t('ask.projectTitle')}
          body={t('ask.projectBody', { payee: fields.payee })}
        >
          <ProjectSelect
            projects={projects}
            value={null}
            label={t('ask.projectTitle')}
            onChange={(projectSlug) => onEdit({ projectSlug })}
          />
        </Box>
      );
  }
}

function Box({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="rounded-xl border border-amber-300 bg-amber-50 p-4"
    >
      <h2 className="font-semibold text-amber-900">{title}</h2>
      <p className="mt-0.5 text-sm text-amber-900">{body}</p>
      {children && <div className="mt-3 grid gap-2">{children}</div>}
    </section>
  );
}

interface OptionProps {
  label: string;
  hint?: string;
  disabled: boolean;
  onClick: () => void;
}

function Option({ label, hint, disabled, onClick }: OptionProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="min-h-11 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-left text-sm text-slate-900 transition hover:border-amber-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60"
    >
      <span className="block font-semibold">{label}</span>
      {hint && <span className="block text-slate-600">{hint}</span>}
    </button>
  );
}
