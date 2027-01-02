import { findBillById, isBill } from './bills';
import type { Expense, ProjectData } from './types';

/** What moving an entry to another project does to the one it leaves. */
export type MoveEffect =
  | { kind: 'bill'; bill: Expense }
  | { kind: 'contract' }
  | { kind: 'payments'; count: number };

export function moveEffect(entry: Expense, project: ProjectData): MoveEffect | null {
  if (isBill(entry)) {
    const count = project.expenses.filter((e) => e.linkedTo === entry.id && !isBill(e)).length;
    return count ? { kind: 'payments', count } : null;
  }
  const bill = findBillById(entry.linkedTo, project.expenses);
  if (bill) return { kind: 'bill', bill };
  const labor = entry.category.trim().toLowerCase() === 'labor';
  return labor && (project.plannedLabor ?? 0) > 0 ? { kind: 'contract' } : null;
}

export type MoveRefusal = 'stale' | 'divided' | 'receipt' | 'forbidden' | 'gone' | 'failed';

/** Why the server did not move an entry, from its status and its answer. */
export function moveRefusal(status: number | undefined, body: unknown): MoveRefusal {
  const error = typeof body === 'object' && body !== null && 'error' in body ? body.error : undefined;
  if (error === 'divided') return 'divided';
  if (error === 'receipt missing' || error === 'receipt storage unavailable') return 'receipt';
  if (error === 'revision conflict' || status === 428) return 'stale';
  if (status === 403) return 'forbidden';
  if (error === 'no entry' || error === 'no project') return 'gone';
  return 'failed';
}

/** The payment that also pays something else, when that is why a bill stayed. */
export function dividedPayment(body: unknown, project: ProjectData): Expense | undefined {
  const id = typeof body === 'object' && body !== null && 'payment' in body ? body.payment : undefined;
  return project.expenses.find((e) => e.id === id);
}

export const movePath = (slug: string, id: string) =>
  `/api/projects/${encodeURIComponent(slug)}/entries/${encodeURIComponent(id)}/move`;

export interface Moved {
  /** Empty when an earlier request had moved the entry already. */
  moved: string[];
  revision: number;
}
