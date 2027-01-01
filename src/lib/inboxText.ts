import type { useTranslation } from '../i18n';
import { formatDate, formatMoney } from './format';
import type { InboxItem, RequiredField } from './inbox';

type Translate = ReturnType<typeof useTranslation>['t'];

const FIELD_LABEL = {
  payee: 'review.paidTo',
  amount: 'fields.amount',
  date: 'fields.date',
} as const;

export function fieldNames(fields: RequiredField[], t: Translate): string {
  return fields.map((field) => t(FIELD_LABEL[field]).toLowerCase()).join(', ');
}

/** "Oct 16, 2026". Always with the year: a wrong year is one of the things a
 *  person checks here. */
export function fullDate(iso: string): string {
  const [year] = iso.split('-');
  return year ? `${formatDate(iso)}, ${year}` : iso;
}

export function amountText(item: InboxItem, t: Translate): string {
  const { amount, currency } = item.fields;
  return amount === null ? t('inbox.noAmount') : formatMoney(amount, currency);
}

/** One line that says what has to be settled first, or null when nothing does. */
export function issueText(item: InboxItem, t: Translate): string | null {
  if (item.status === 'failed') return t('issue.failed');
  const [question] = item.questions;
  if (!question) return null;
  switch (question.type) {
    case 'duplicate': {
      const { match, certain } = question;
      if (match.inboxId) return t(certain ? 'issue.copy' : 'issue.maybeCopy');
      return t(certain ? 'issue.entered' : 'issue.maybeEntered', {
        project: match.projectName ?? '',
        date: formatDate(match.date),
      });
    }
    case 'missing':
      return t('issue.missing', { fields: fieldNames(question.fields, t) });
    case 'date':
      return t('issue.date', {
        first: formatDate(question.options[0]),
        second: formatDate(question.options[1]),
      });
    case 'paid':
      return question.documentType === 'payment'
        ? t('issue.items')
        : t(`issue.${question.documentType}`);
    case 'checking':
      return t('ask.checkingTitle');
    case 'project':
      return t('issue.firstPayment', { payee: item.fields.payee });
  }
}
