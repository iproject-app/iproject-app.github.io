import { useCallback } from 'react';
import { ApiError, useApi } from './api';
import { movePath, type Moved } from './move';

export interface CreatedProject {
  revision?: number;
  slug: string;
  name: string;
}

/** POST /api/projects { name } → { slug, name } */
export function useCreateProject() {
  const api = useApi();
  return useCallback(
    async (name: string): Promise<CreatedProject> =>
      api<CreatedProject>('/api/projects', {
        method: 'POST',
        body: { name },
      }),
    [api],
  );
}

/** POST /api/projects/<slug>/rename { name } → { slug, name } */
export function useRenameProject() {
  const api = useApi();
  return useCallback(
    async (slug: string, name: string, revision?: number): Promise<CreatedProject> =>
      api<CreatedProject>(
        `/api/projects/${encodeURIComponent(slug)}/rename`,
        {
          method: 'POST',
          body: { name },
          ...(revision === undefined ? {} : { headers: { 'If-Match': `"${revision}"` } }),
        },
      ),
    [api],
  );
}

/** Moves an entry, its receipt and, with a bill, its payments. */
export function useMoveEntry() {
  const api = useApi();
  return useCallback(
    async (slug: string, id: string, to: string, revision?: number): Promise<Moved> => {
      const send = () => api<Moved>(movePath(slug, id), { method: 'POST', body: { to, revision } });
      try {
        return await send();
      } catch (error) {
        // fetch throws a TypeError when the answer is lost. The server moves
        // an entry once, so asking again is safe.
        if (error instanceof ApiError || !(error instanceof TypeError)) throw error;
        return send();
      }
    },
    [api],
  );
}

export interface DeletedProject {
  slug: string;
  trashed: string;
}

/** POST /api/projects/<slug>/delete → { slug, trashed }. Server moves the
 *  project tree into projects/.trash/<slug>-<timestamp> so the action is
 *  reversible on the cluster's filesystem. */
export function useDeleteProject() {
  const api = useApi();
  return useCallback(
    async (slug: string): Promise<DeletedProject> =>
      api<DeletedProject>(
        `/api/projects/${encodeURIComponent(slug)}/delete`,
        { method: 'POST' },
      ),
    [api],
  );
}
