import { normalizeContactName } from '../../src/lib/contacts';
import { schedule, type CheckpointRow } from '../../src/lib/schedule';
import { paidOnCategory } from '../../src/lib/summaries';
import type { Expense, ProjectData } from '../../src/lib/types';

/** Somebody else changed the same thing since it was opened. */
export class Changed extends Error {}

export type Change = (project: ProjectData) => ProjectData;

export const same = (a: Expense, b: Expense) => {
  const names = [...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof Expense)[];
  return names.every((name) => a[name] === b[name]);
};

const withNames = (entry: Expense, project: ProjectData): Expense => ({
  ...entry,
  payer: normalizeContactName(entry.payer, project.contacts ?? []),
  payee: normalizeContactName(entry.payee, project.contacts ?? []),
});

/** Adding the same entry twice leaves one, so a save can be sent again. */
export const add = (entry: Expense): Change => (project) => ({
  ...project,
  expenses: [...project.expenses.filter((e) => e.id !== entry.id), withNames(entry, project)],
});

export const edit = (before: Expense, after: Expense): Change => (project) => {
  const next = withNames(after, project);
  const now = project.expenses.find((e) => e.id === before.id);
  if (!now || !(same(now, before) || same(now, next))) throw new Changed();
  return { ...project, expenses: project.expenses.map((e) => (e.id === before.id ? next : e)) };
};

export const remove = (before: Expense): Change => (project) => {
  const now = project.expenses.find((e) => e.id === before.id);
  if (!now) return project;
  if (!same(now, before)) throw new Changed();
  return { ...project, expenses: project.expenses.filter((e) => e.id !== before.id) };
};

/** Who pays most often in a project. It fills in "Paid by". */
export function usualPayer(project: ProjectData | undefined): string {
  const times = new Map<string, number>();
  for (const { payer } of project?.expenses ?? []) if (payer) times.set(payer, (times.get(payer) ?? 0) + 1);
  return [...times].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

export const newestFirst = (entries: Expense[]) =>
  [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

/** Another entry with the same amount and date, in any project. */
export function repeatOf(entry: Expense, projects: ProjectData[]): { entry: Expense; project: ProjectData } | null {
  for (const project of projects) {
    for (const other of project.expenses) {
      const linked = other.linkedTo === entry.id || entry.linkedTo === other.id;
      if (other.id === entry.id || linked || other.date !== entry.date || other.amount !== entry.amount) continue;
      if ((other.currency ?? 'BRL') === (entry.currency ?? 'BRL')) return { entry: other, project };
    }
  }
  return null;
}

export interface Contract {
  agreed: number;
  paid: number;
  toGo: number;
  /** Each payment of the plan, with what the money paid so far covers. */
  plan: (CheckpointRow & { covered: boolean })[];
}

/** A project has one contract: its price is compared with what is paid on labor. */
export function contractOf(project: ProjectData): Contract | null {
  if (!project.plannedLabor || project.plannedLabor <= 0) return null;
  const paid = paidOnCategory(project.expenses, 'Labor');
  let sum = 0;
  const plan = schedule(project).map((row) => {
    sum += row.amount;
    return { ...row, covered: paid - sum > -0.01 };
  });
  return { agreed: project.plannedLabor, paid, toGo: Math.max(0, project.plannedLabor - paid), plan };
}
