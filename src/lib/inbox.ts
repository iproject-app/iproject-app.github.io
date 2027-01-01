import { createContext, useContext } from 'react';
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

export type UploadError = 'unsupported' | 'tooLarge' | 'full' | 'failed';

export interface Upload {
  key: string;
  name: string;
  /** Undefined while it is being sent. */
  error?: UploadError;
}

export type InboxNotice =
  | { kind: 'saved'; count: number; unsaved: number; undo: string[] }
  | { kind: 'discarded'; undo: string[] }
  | { kind: 'entryChanged' }
  | { kind: 'error' };

export interface SaveRequest {
  id: string;
  projectSlug: string;
}

export interface Inbox {
  /** False until the server is known to have an inbox. */
  available: boolean;
  items: InboxItem[];
  loading: boolean;
  /** The list could not be refreshed. */
  offline: boolean;
  uploads: Upload[];
  notice: InboxNotice | null;
  add: (files: File[]) => void;
  retryUpload: (key: string) => void;
  dismissUpload: (key: string) => void;
  /** Resolves to the item as the server has it, or null when it failed. */
  edit: (id: string, edit: InboxEdit) => Promise<InboxItem | null>;
  retry: (id: string) => Promise<void>;
  /** Resolves to the ids that were saved. */
  save: (requests: SaveRequest[]) => Promise<string[]>;
  discard: (id: string) => Promise<boolean>;
  undo: () => Promise<void>;
  dismissNotice: () => void;
}

const unavailable: Inbox = {
  available: false,
  items: [],
  loading: false,
  offline: false,
  uploads: [],
  notice: null,
  add: () => undefined,
  retryUpload: () => undefined,
  dismissUpload: () => undefined,
  edit: async () => null,
  retry: async () => undefined,
  save: async () => [],
  discard: async () => false,
  undo: async () => undefined,
  dismissNotice: () => undefined,
};

export const InboxContext = createContext<Inbox>(unavailable);

export function useInbox(): Inbox {
  return useContext(InboxContext);
}

export function isReady(item: InboxItem): boolean {
  return (
    item.status === 'waiting' &&
    item.questions.length === 0 &&
    item.projectSlug !== null
  );
}

/** Nothing is left for a person to settle, but the server is still comparing. */
export function isChecking(item: InboxItem): boolean {
  return item.questions[0]?.type === 'checking';
}

/** Receipts that can be opened: everything that has been read, or could not be. */
export function openable(items: InboxItem[]): InboxItem[] {
  return items.filter((item) => item.status !== 'reading');
}

/** The total of several receipts, or null when they are not all in BRL. */
export function totalInBRL(items: InboxItem[]): number | null {
  if (items.some((item) => item.fields.currency !== 'BRL')) return null;
  return items.reduce((sum, item) => sum + (item.fields.amount ?? 0), 0);
}
