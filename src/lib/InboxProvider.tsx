import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { ApiError, useApi } from './api';
import { blobToBase64 } from './processReceipt';
import { reviewsPath, type OpenQuestion } from './reviews';
import { shrinkImage } from './shrinkImage';
import {
  InboxContext,
  type Inbox,
  type InboxEdit,
  type InboxItem,
  type InboxNotice,
  type SaveRequest,
  type Upload,
  type UploadError,
} from './inbox';

const POLL_MS = 2000;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface SaveResult {
  id: string;
  saved?: true;
  error?: string;
}

function uploadErrorKind(error: unknown): UploadError {
  if (error instanceof ApiError) {
    if (error.status === 413) return 'tooLarge';
    if (error.status === 415) return 'unsupported';
    if (error.status === 409) return 'full';
  }
  return 'failed';
}

let uploadCount = 0;

export function InboxProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const { isAuthenticated } = useAuth0();
  const enabled = isAuthenticated || import.meta.env.VITE_E2E === 'true';
  const [items, setItems] = useState<InboxItem[]>([]);
  const [asked, setAsked] = useState<OpenQuestion[]>([]);
  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [notice, setNotice] = useState<InboxNotice | null>(null);
  const files = useRef(new Map<string, File>());
  // Changes run one after another, so a field edit always reaches the server
  // before the save that follows it.
  const changes = useRef<Promise<unknown>>(Promise.resolve());
  const sending = useRef<Promise<unknown>>(Promise.resolve());
  // A list requested before a change says nothing about what came after it.
  const changeCount = useRef(0);

  const refresh = useCallback(async () => {
    const startedAt = changeCount.current;
    try {
      const response = await api<{ items?: InboxItem[]; questions?: OpenQuestion[] }>('/api/inbox');
      // A server without an inbox answers 404, or with the app's own page.
      const list = response?.items;
      setAvailable(Array.isArray(list));
      setOffline(false);
      if (Array.isArray(list) && startedAt === changeCount.current) {
        setItems(list);
        setAsked(Array.isArray(response.questions) ? response.questions : []);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) setAvailable(false);
      else setOffline(true);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [enabled, refresh]);

  const reading = items.some(
    (item) => item.status === 'reading' || item.questions.some((q) => q.type === 'checking'),
  );
  useEffect(() => {
    if (!enabled || !reading) return;
    let timer = 0;
    let stopped = false;
    const tick = async () => {
      await refresh();
      if (!stopped) timer = window.setTimeout(tick, POLL_MS);
    };
    timer = window.setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [enabled, reading, refresh]);

  const isSending = uploads.some((upload) => !upload.error);
  useEffect(() => {
    if (!isSending) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isSending]);

  const change = useCallback(<T,>(run: () => Promise<T>): Promise<T> => {
    const next = changes.current.then(async () => {
      changeCount.current += 1;
      try {
        return await run();
      } finally {
        changeCount.current += 1;
      }
    });
    changes.current = next.catch(() => undefined);
    return next;
  }, []);

  const send = useCallback(
    (key: string) => {
      const file = files.current.get(key);
      if (!file) return;
      const fail = (error: UploadError) =>
        setUploads((list) => list.map((u) => (u.key === key ? { ...u, error } : u)));
      // One at a time: a phone connection sends them no faster together.
      sending.current = sending.current.then(async () => {
        try {
          const blob = await shrinkImage(file);
          if (blob.size > MAX_FILE_BYTES) return fail('tooLarge');
          const contentBase64 = await blobToBase64(blob);
          const item = await api<InboxItem>('/api/inbox', {
            method: 'POST',
            body: { originalName: file.name, contentBase64 },
          });
          changeCount.current += 1;
          setItems((list) => [...list.filter((i) => i.id !== item.id), item]);
          files.current.delete(key);
          setUploads((list) => list.filter((u) => u.key !== key));
        } catch (error) {
          fail(uploadErrorKind(error));
        }
      });
    },
    [api],
  );

  const add = useCallback(
    (added: File[]) => {
      const fresh = added.map((file) => {
        const key = `upload-${++uploadCount}`;
        files.current.set(key, file);
        return { key, name: file.name };
      });
      setUploads((list) => [...list, ...fresh]);
      fresh.forEach(({ key }) => send(key));
    },
    [send],
  );

  const retryUpload = useCallback(
    (key: string) => {
      setUploads((list) =>
        list.map((u) => (u.key === key ? { key: u.key, name: u.name } : u)),
      );
      send(key);
    },
    [send],
  );

  const dismissUpload = useCallback((key: string) => {
    files.current.delete(key);
    setUploads((list) => list.filter((u) => u.key !== key));
  }, []);

  const edit = useCallback(
    async (id: string, body: InboxEdit) => {
      try {
        const item = await change(() =>
          api<InboxItem>(`/api/inbox/${id}`, { method: 'POST', body }),
        );
        setItems((list) => list.map((i) => (i.id === id ? item : i)));
        // Questions about one receipt can depend on another.
        void refresh();
        return item;
      } catch {
        setNotice({ kind: 'error' });
        return null;
      }
    },
    [api, change, refresh],
  );

  const retry = useCallback(
    async (id: string) => {
      try {
        const item = await change(() =>
          api<InboxItem>(`/api/inbox/${id}/retry`, { method: 'POST', body: {} }),
        );
        setItems((list) => list.map((i) => (i.id === id ? item : i)));
      } catch {
        setNotice({ kind: 'error' });
      }
    },
    [api, change],
  );

  const save = useCallback(
    async (requests: SaveRequest[]) => {
      try {
        const { results } = await change(() =>
          api<{ results: SaveResult[] }>('/api/inbox/save', {
            method: 'POST',
            body: { items: requests },
          }),
        );
        const saved = results.filter((r) => r.saved).map((r) => r.id);
        setItems((list) => list.filter((i) => !saved.includes(i.id)));
        setNotice(
          saved.length
            ? {
                kind: 'saved',
                count: saved.length,
                unsaved: results.length - saved.length,
                undo: saved,
              }
            : { kind: 'error' },
        );
        await refresh();
        return saved;
      } catch {
        // The answer was lost, so the list decides what was saved.
        setNotice({ kind: 'error' });
        await refresh();
        return [];
      }
    },
    [api, change, refresh],
  );

  const discard = useCallback(
    async (id: string) => {
      try {
        await change(() =>
          api(`/api/inbox/${id}/discard`, { method: 'POST', body: {} }),
        );
      } catch {
        setNotice({ kind: 'error' });
        return false;
      }
      setItems((list) => list.filter((i) => i.id !== id));
      setNotice({ kind: 'discarded', undo: [id] });
      await refresh();
      return true;
    },
    [api, change, refresh],
  );

  const undo = useCallback(async () => {
    if (!notice || !('undo' in notice)) return;
    setNotice(null);
    let problem: InboxNotice | null = null;
    // Last first: a payment has to go before the bill it was linked to.
    for (const id of [...notice.undo].reverse()) {
      try {
        await change(() =>
          api(`/api/inbox/${id}/restore`, { method: 'POST', body: {} }),
        );
      } catch (error) {
        const changed = error instanceof ApiError && error.status === 409;
        problem = { kind: changed ? 'entryChanged' : 'error' };
      }
    }
    setNotice(problem);
    await refresh();
  }, [api, change, notice, refresh]);

  const settle = useCallback(
    async ({ projectSlug, entryId, by }: OpenQuestion) => {
      try {
        await change(() => api(reviewsPath(projectSlug), { method: 'POST', body: { entryId, state: 'settled', by: by.id } }));
      } catch {
        setNotice({ kind: 'error' });
        return false;
      }
      setAsked((list) => list.filter((q) => q.entryId !== entryId || q.by.id !== by.id));
      return true;
    },
    [api, change],
  );

  const dismissNotice = useCallback(() => setNotice(null), []);

  const value = useMemo<Inbox>(
    () => ({
      available: enabled && available,
      items,
      asked,
      settle,
      refresh,
      loading,
      offline,
      uploads,
      notice,
      add,
      retryUpload,
      dismissUpload,
      edit,
      retry,
      save,
      discard,
      undo,
      dismissNotice,
    }),
    [enabled, available, items, asked, settle, refresh, loading, offline, uploads, notice, add, retryUpload,
      dismissUpload, edit, retry, save, discard, undo, dismissNotice],
  );

  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>;
}
