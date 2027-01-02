import { fullName, parentOf, partsOf } from './subcontracts';
import type { Project } from './types';

export type Role = NonNullable<Project['role']>;
/** The roles that can be given. */
export type Given = Exclude<Role, 'owner'>;

export interface Person {
  id: string;
  name: string | null;
  email: string | null;
  /** Null when it is not the same in every project. */
  role: Role | null;
  allProjects: boolean;
  projects: {
    slug: string;
    name: string;
    role: Role;
    since?: string;
    /** The project above, when the role comes from there. */
    from?: string | null;
  }[];
}

/** A link that nobody has opened. */
export interface Link {
  id: string;
  name: string;
  role: Given;
  allProjects: boolean;
  projects: { slug: string; name: string }[];
  expiresAt: string;
  expired: boolean;
}

export interface People {
  people: Person[];
  links: Link[];
}

/** Which projects somebody gets. */
export interface Scope {
  all: boolean;
  slugs: string[];
}

export interface Share {
  name: string;
  role: Given;
  scope: Scope;
  /** An earlier link that this one is instead of. */
  replaces?: string;
}

/** An older server says no role. It refuses by itself what is not allowed. */
export const roleIn = (projects: Project[] | null, slug: string | null | undefined): Role =>
  projects?.find((p) => p.slug === slug)?.role ?? 'owner';
export const mayChange = (role: Role) => role !== 'reviewer';
export const changeable = (projects: Project[]) => projects.filter((p) => mayChange(p.role ?? 'owner'));
export const owned = (projects: Project[]) => projects.filter((p) => p.role === 'owner');

export const nameOf = (person: Pick<Person, 'name' | 'email'>): string | null => person.name || person.email;

/** The projects that were given by themselves, not through the one above. */
const direct = (of: { projects: { slug: string; from?: string | null }[] }) => of.projects.filter((p) => !p.from).map((p) => p.slug);

/** Without the subcontracts of a project that is in it too. */
const topmost = (projects: Project[], slugs: string[]) =>
  slugs.filter((slug) => !slugs.includes(parentOf(projects, slug)?.slug ?? ''));

export const scopeOf = (of: Pick<Person, 'allProjects' | 'projects'> | Link, projects: Project[]): Scope => ({
  all: of.allProjects,
  slugs: of.allProjects ? [] : topmost(projects, direct(of)),
});

/** The project above it is picked, so this one comes with it. */
export const isIncluded = (scope: Scope, projects: Project[], slug: string) =>
  scope.slugs.includes(parentOf(projects, slug)?.slug ?? '');

export function togglePick(scope: Scope, projects: Project[], slug: string): Scope {
  if (scope.slugs.includes(slug)) return { ...scope, slugs: scope.slugs.filter((one) => one !== slug) };
  const inside = partsOf(projects, slug).map((p) => p.slug);
  return { ...scope, slugs: [...scope.slugs.filter((one) => !inside.includes(one)), slug] };
}

export const isEmpty = ({ all, slugs }: Scope) => !all && !slugs.length;

/** The names of what somebody can open. */
export function namesIn(of: Pick<Person, 'allProjects' | 'projects'> | Link, projects: Project[]): string[] {
  const { slugs } = scopeOf(of, projects);
  // Without one of their own, each comes through a project of another owner.
  const shown = slugs.length ? of.projects.filter((p) => slugs.includes(p.slug)) : of.projects;
  return shown.map((p) => {
    const known = projects.find((one) => one.slug === p.slug);
    return known ? fullName(known, projects) : p.name;
  });
}

const ids = ({ all, slugs }: Scope) => (all ? { allProjects: true } : { projects: slugs });

export const inviteBody = ({ name, role, scope, replaces }: Share) => ({
  name: name.trim(),
  role,
  ...ids(scope),
  ...(replaces ? { replaces } : {}),
});
export const changeBody = ({ role, scope }: Pick<Share, 'role' | 'scope'>) => ({ role, ...ids(scope) });
export const personPath = (id: string) => `/api/people/${encodeURIComponent(id)}`;

/** Whole days until a link stops working, at least one. */
export const daysLeft = (link: Link, now = Date.now()) =>
  Math.max(1, Math.ceil((Date.parse(link.expiresAt) - now) / 86_400_000));

const RANK: Record<Role, number> = { owner: 2, member: 1, reviewer: 0 };
const rank = (role?: Role) => (role ? RANK[role] ?? 0 : -1);

/** Who gets access, or a higher role, when projects become part of others. */
export function whoGains(people: Person[], moves: [slug: string, to: string | null][]): { person: Person; role: Role }[] {
  return people.flatMap((person) => {
    const roleOf = (slug: string | null) => person.projects.find((p) => p.slug === slug)?.role;
    const gained = moves.flatMap(([slug, to]) => {
      const above = to ? roleOf(to) : undefined;
      return above && rank(above) > rank(roleOf(slug)) ? [above] : [];
    });
    return gained.length ? [{ person, role: gained.sort((a, b) => rank(b) - rank(a))[0] }] : [];
  });
}

/** What a server without sharing sends is not a list of people. */
export const isPeople = (answer: unknown): answer is People =>
  typeof answer === 'object' && answer !== null && Array.isArray((answer as People).people) && Array.isArray((answer as People).links);
