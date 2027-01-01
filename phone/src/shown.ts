/** What a sheet can show. */
export type Shown =
  | { kind: 'entry'; slug: string; id: string }
  | { kind: 'inbox'; id: string }
  | { kind: 'project'; slug: string }
  | { kind: 'contract'; slug: string };
