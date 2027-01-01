import type { ExpenseKind } from './types';

export interface InboxFields {
  payee: string;
  payer: string;
  amount: number | null;
  date: string;
  currency: string;
  category: string;
  description: string;
  kind: ExpenseKind;
}

export interface DuplicateMatch {
  id: string;
  /** Set when the match is an entry in a project. */
  projectSlug: string | null;
  projectName: string | null;
  /** Set when the match is another receipt in the inbox. */
  inboxId: string | null;
  payee: string;
  date: string;
  amount: number | null;
  currency: string;
  transactionId: string;
}

/** Why two receipts are thought to be the same payment. */
export type DuplicateReason = 'file' | 'id' | 'similarId' | 'noId';

export type RequiredField = 'payee' | 'amount' | 'date';

export type InboxQuestion =
  | {
      type: 'duplicate';
      certain: boolean;
      reason: DuplicateReason;
      match: DuplicateMatch;
    }
  | { type: 'missing'; fields: RequiredField[] }
  | { type: 'date'; text: string; options: string[] }
  | {
      type: 'paid';
      documentType: 'payment' | 'order' | 'quote' | 'invoice';
      itemsTotal: number | null;
    }
  | { type: 'project' }
  /** The server is still reading earlier receipts of the same amount. */
  | { type: 'checking' };

export interface InboxItem {
  id: string;
  status: 'reading' | 'waiting' | 'failed';
  originalName: string;
  isPdf: boolean;
  createdAt: string;
  projectSlug: string | null;
  transactionId: string | null;
  fields: InboxFields;
  questions: InboxQuestion[];
}

export interface InboxEdit {
  fields?: Partial<Omit<InboxFields, 'kind'>>;
  projectSlug?: string;
  /** `separate` is the id of a match that is another payment. */
  answers?: { separate?: string; date?: string; paid?: 'payment' | 'bill' };
}
