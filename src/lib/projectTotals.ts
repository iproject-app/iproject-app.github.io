import { useEffect, useState } from 'react';
import { useApi } from './api';
import { addUp, type Totals } from './subcontracts';
import type { Project, ProjectData } from './types';

/** Loads the projects, and adds up any of them. Null until all of those are
 *  loaded, `false` when one did not load. */
export function useTotals(projects: Project[] | null): (slugs: string[]) => Totals | null | false {
  const api = useApi();
  const [loaded, setLoaded] = useState<Record<string, ProjectData | false>>({});
  const slugs = (projects ?? []).map((p) => p.slug).join(' ');
  useEffect(() => {
    let cancelled = false;
    setLoaded({});
    for (const slug of slugs.split(' ').filter(Boolean)) {
      api<ProjectData>(`/api/data?project=${encodeURIComponent(slug)}`)
        // Something else than a project must not take the whole page down.
        .then((data) => Array.isArray(data?.expenses) && data, () => false as const)
        .then((data) => {
          if (!cancelled) setLoaded((all) => ({ ...all, [slug]: data }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [api, slugs]);
  return (wanted) => {
    const all = wanted.map((slug) => loaded[slug]);
    if (all.includes(false)) return false;
    const data = all.filter((one): one is ProjectData => Boolean(one));
    return data.length === wanted.length ? addUp(data) : null;
  };
}
