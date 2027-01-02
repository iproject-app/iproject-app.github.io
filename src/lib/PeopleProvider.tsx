import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { useLocation } from 'react-router-dom';
import { ApiError, useApi } from './api';
import { changeBody, inviteBody, isPeople, personPath, type Share } from './people';
import { PeopleContext, type Sharing } from './usePeople';

export function PeopleProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const { isAuthenticated } = useAuth0();
  const enabled = isAuthenticated || import.meta.env.VITE_E2E === 'true';
  const { pathname } = useLocation();
  const [people, setPeople] = useState<Sharing['people']>(null);
  const [available, setAvailable] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const answer = await api<unknown>('/api/people');
      if (!isPeople(answer)) throw new ApiError('No people', 404, answer);
      setPeople(answer);
      setAvailable(true);
    } catch (error) {
      setPeople(false);
      // 403 is somebody who owns no project.
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) setAvailable(false);
    }
  }, [api]);

  // Somebody who makes their first project can share it from then on.
  const at = available ? '' : pathname;
  useEffect(() => {
    if (enabled) void refresh();
  }, [enabled, refresh, at]);

  const sharing = useMemo<Sharing>(
    () => ({
      people,
      available,
      refresh,
      invite: async (share: Share) => {
        const { url } = await api<{ url: string }>('/api/invites', { method: 'POST', body: inviteBody(share) });
        void refresh();
        return url;
      },
      change: async (id, share) => {
        await api(personPath(id), { method: 'POST', body: changeBody(share) });
        await refresh();
      },
      stop: async (id) => {
        const { stopped } = await api<{ stopped: boolean }>(personPath(id), { method: 'POST', body: { stop: true } });
        await refresh();
        return stopped;
      },
    }),
    [api, available, people, refresh],
  );
  return <PeopleContext.Provider value={sharing}>{children}</PeopleContext.Provider>;
}
