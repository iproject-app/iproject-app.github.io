import { createContext, useContext } from 'react';
import type { InboxEdit, InboxItem } from './inboxItem';
import type { OpenQuestion } from './reviews';

export type * from './inboxItem';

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
  /** What people ask about entries in the projects that the person owns. */
  asked: OpenQuestion[];
  /** False when it failed. */
  settle: (question: OpenQuestion) => Promise<boolean>;
  refresh: () => Promise<void>;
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
  asked: [],
  settle: async () => false,
  refresh: async () => undefined,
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
