import { toBRL, totalOutstanding } from './bills';
import { paidOnCategory, totalSpent } from './summaries';
import type { Project, ProjectData } from './types';

export interface Group {
  project: Project;
  parts: Project[];
}

const byName = (a: Project, b: Project) => a.name.localeCompare(b.name);

/** The subcontracts of a project, in the order of their names. */
export const partsOf = (projects: Project[], slug: string): Project[] =>
  projects.filter((p) => p.partOf === slug && p.slug !== slug).sort(byName);

/** The project that this one is a subcontract of. */
export const parentOf = (projects: Project[], slug: string): Project | undefined => {
  const to = projects.find((p) => p.slug === slug)?.partOf;
  return to ? projects.find((p) => p.slug === to) : undefined;
};

/** Each project with its subcontracts. */
export const grouped = (projects: Project[]): Group[] =>
  projects
    .filter((p) => !parentOf(projects, p.slug))
    .sort(byName)
    .map((project) => ({ project, parts: partsOf(projects, project.slug) }));

/** "Beach house - Flooring" is "Flooring" inside "Beach house". */
export function shortName(name: string, parent: string): string {
  if (name.slice(0, parent.length).toLowerCase() !== parent.toLowerCase()) return name;
  return /^\s*[-–—:/|]\s*(\S.*)$/.exec(name.slice(parent.length))?.[1] ?? name;
}

/** "Flooring" of "Beach house" is "Beach house - Flooring" outside of it. */
export function fullName(project: Project, projects: Project[]): string {
  const parent = parentOf(projects, project.slug);
  return parent ? `${parent.name} - ${shortName(project.name, parent.name)}` : project.name;
}

/** Whether the server knows subcontracts. An older one leaves them out. */
export const knowsParts = (projects: Project[]) => projects.some((p) => p.partOf !== undefined);

/** Projects that `slug` can be a subcontract of. */
export const canHold = (projects: Project[], slug: string) =>
  projects.filter((p) => p.slug !== slug && p.role === 'owner' && !parentOf(projects, p.slug)).sort(byName);

/** Projects that are, or can be, subcontracts of `slug`. */
export const canBePart = (projects: Project[], slug: string) =>
  projects
    .filter((p) => p.slug !== slug && p.role === 'owner' && !partsOf(projects, p.slug).length)
    .filter((p) => (parentOf(projects, p.slug)?.slug ?? slug) === slug)
    .sort(byName);

export interface Totals {
  paid: number;
  labor: number;
  materials: number;
  /** Every other kind, with refunds taken off. */
  other: number;
  bills: number;
  /** The agreed prices less the labor that is paid. */
  contracts: number;
  outstanding: number;
  hasContract: boolean;
  /** The date of the last payment. */
  last: string | null;
}

/** Adds up projects, in reais. */
export function addUp(all: ProjectData[]): Totals {
  const sum = (of: (project: ProjectData) => number) => all.reduce((total, project) => total + of(project), 0);
  const paid = sum((p) => totalSpent(p.expenses));
  const labor = sum((p) => paidOnCategory(p.expenses, 'Labor'));
  const materials = sum((p) => paidOnCategory(p.expenses, 'Materials'));
  const bills = sum((p) => totalOutstanding(p.expenses));
  // What is paid over one price does not pay for another contract.
  const contracts = sum((p) => Math.max(0, (p.plannedLabor ?? 0) - paidOnCategory(p.expenses, 'Labor')));
  const payments = all.flatMap((p) => p.expenses.filter((e) => e.kind !== 'bill' && toBRL(e) > 0));
  return {
    paid,
    labor,
    materials,
    other: paid - labor - materials,
    bills,
    contracts,
    outstanding: bills + contracts,
    hasContract: all.some((p) => (p.plannedLabor ?? 0) > 0),
    last: payments.reduce<string | null>((last, e) => (e.date && (!last || e.date > last) ? e.date : last), null),
  };
}

/** Half a cent or less is nothing. */
export const some = (amount: number) => Math.abs(amount) > 0.005;

export const partOfPath = (slug: string) => `/api/projects/${encodeURIComponent(slug)}/part-of`;
