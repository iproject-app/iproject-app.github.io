import type { Expense, ProjectData } from './types';

/** What a person said about an entry. Each has one answer, the last one. */
export interface Review {
  entryId: string;
  state: 'right' | 'question' | 'settled';
  note: string;
  at: string;
  by: { id: string; name: string | null };
  mine: boolean;
}

/** A question in a project that the person owns. */
export interface OpenQuestion extends Review {
  projectSlug: string;
  projectName: string;
  entry: { payee: string; date: string; amount: number; currency: string };
}

/** What a person sends. `by` is whose question it settles. */
export type Answer = Pick<Review, 'entryId' | 'state'> & { note?: string; by?: string };

export const reviewsPath = (slug: string) => `/api/projects/${encodeURIComponent(slug)}/reviews`;
export const MAX_NOTE = 1000;

export const reviewsOf = (data: Pick<ProjectData, 'reviews'>, entryId: string) =>
  (data.reviews ?? []).filter((r) => r.entryId === entryId);

/** The reviews with a new one instead of what the same person said before. */
export const withReview = (reviews: Review[] | undefined, review: Review): Review[] => [
  ...(reviews ?? []).filter((r) => r.entryId !== review.entryId || r.by.id !== review.by.id),
  review,
];

const said = (e?: Expense) => e && JSON.stringify([e.amount, e.date, e.payee, e.currency ?? 'BRL']);

/** "Right" was about an amount, a date and a payee. It ends when they change. */
export function afterChange<T extends ProjectData>(before: T | null, next: T): T {
  if (!before || !next.reviews?.length) return next;
  const find = (data: ProjectData, id: string) => said(data.expenses.find((e) => e.id === id));
  return { ...next, reviews: next.reviews.filter((r) => r.state !== 'right' || find(before, r.entryId) === find(next, r.entryId)) };
}
