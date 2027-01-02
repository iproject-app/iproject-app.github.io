import { describe, expect, test } from 'vitest';
import { changeBody, daysLeft, inviteBody, isIncluded, namesIn, scopeOf, togglePick, whoGains, type Link, type Person } from './people';
import { afterChange, withReview, type Review } from './reviews';
import type { Project, ProjectData } from './types';

const project = (slug: string, name: string, partOf: string | null = null): Project => ({ slug, name, partOf, role: 'owner', expenseCount: 0, total: 0 });
const projects = [project('house', 'Beach house'), project('floor', 'Beach house - Flooring', 'house'), project('pool', 'Pool', 'house'), project('trip', 'Lisbon trip')];
const person = (id: string, given: [slug: string, role: 'owner' | 'member' | 'reviewer', from?: string][]): Person => ({
  id, name: id, email: null, role: null, allProjects: false,
  projects: given.map(([slug, role, from]) => ({ slug, name: slug, role, from: from ?? null })),
});

describe('which projects are shared', () => {
  test('a picked project takes the place of its subcontracts', () => {
    const scope = togglePick({ all: false, slugs: ['floor', 'trip'] }, projects, 'house');
    expect(scope.slugs).toEqual(['trip', 'house']);
    expect(isIncluded(scope, projects, 'floor')).toBe(true);
    expect(isIncluded(scope, projects, 'trip')).toBe(false);
  });

  test('access that comes from the project above is not given a second time', () => {
    const ana = person('Ana', [['house', 'member'], ['floor', 'member', 'house'], ['pool', 'member', 'house']]);
    expect(scopeOf(ana, projects)).toEqual({ all: false, slugs: ['house'] });
    expect(namesIn(ana, projects)).toEqual(['Beach house']);
  });

  test('a subcontract by itself is named with its project', () => {
    expect(namesIn(person('Marcos', [['floor', 'reviewer']]), projects)).toEqual(['Beach house - Flooring']);
  });

  test('"All" sends no list of projects', () => {
    expect(inviteBody({ name: ' Ana ', role: 'member', scope: { all: true, slugs: ['trip'] } })).toEqual({ name: 'Ana', role: 'member', allProjects: true });
    expect(changeBody({ role: 'reviewer', scope: { all: false, slugs: ['trip'] } })).toEqual({ role: 'reviewer', projects: ['trip'] });
  });
});

describe('who gets access when projects are put together', () => {
  const people = [
    person('Ana', [['house', 'member']]),
    person('Marcos', [['trip', 'reviewer']]),
    person('Rita', [['house', 'reviewer'], ['trip', 'member']]),
  ];
  test('names the people of the project above who did not have it', () => {
    expect(whoGains(people, [['trip', 'house']]).map((g) => [g.person.id, g.role])).toEqual([['Ana', 'member']]);
  });
  test('names somebody who gets a higher role', () => {
    const marcos = person('Marcos', [['house', 'member'], ['trip', 'reviewer']]);
    expect(whoGains([marcos], [['trip', 'house']])).toEqual([{ person: marcos, role: 'member' }]);
  });
  test('names nobody when a project is taken out', () => {
    expect(whoGains(people, [['trip', null]])).toEqual([]);
  });
});

test('a link counts whole days, and never less than one', () => {
  const at = (expiresAt: string) => daysLeft({ expiresAt } as Link, Date.parse('2026-12-10T12:00:00Z'));
  expect(at('2026-12-15T11:00:00Z')).toBe(5);
  expect(at('2026-12-10T12:30:00Z')).toBe(1);
});

describe('answers', () => {
  const review = (state: Review['state'], by: string, entryId = 'e1'): Review => ({ entryId, state, note: '', at: '2026-12-13', by: { id: by, name: by }, mine: false });
  const data = { expenses: [{ id: 'e1', amount: 10, date: '2026-12-01', payee: 'Marcos' }], reviews: [review('right', 'a'), review('question', 'b')] } as unknown as ProjectData;

  test('a new answer replaces only the earlier one of the same person', () => {
    expect(withReview(data.reviews, review('settled', 'b')).map((r) => r.state)).toEqual(['right', 'settled']);
  });
  test('"right" ends when the amount changes, and a question stays', () => {
    const next = { ...data, expenses: [{ ...data.expenses[0], amount: 11 }] };
    expect(afterChange(data, next).reviews?.map((r) => r.state)).toEqual(['question']);
  });
  test('"right" stays when something else changes', () => {
    const next = { ...data, expenses: [{ ...data.expenses[0], description: 'Tiles' }] };
    expect(afterChange(data, next).reviews).toHaveLength(2);
  });
});
