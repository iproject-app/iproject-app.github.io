import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { InboxEdit, InboxItem } from '../../src/lib/inboxItem';
import { movePath, moveRefusal, type Moved } from '../../src/lib/move';
import { changeBody, inviteBody, isPeople, personPath, type People, type Share } from '../../src/lib/people';
import { afterChange, reviewsPath, withReview, type Answer, type OpenQuestion, type Review } from '../../src/lib/reviews';
import { partOfPath } from '../../src/lib/subcontracts';
import type { Project, ProjectData } from '../../src/lib/types';
import type { Change } from './entries';
import { readForSending, within, type Picked } from './files';
import { asker, projectPath, ServerError, type Token } from './server';
import { SignedOut } from './signin';

const READ_MS = 30_000;
const POLL_MS = 2000;
const OFFLINE_MS = 5000;
const CHOSEN_KEY = 'chosen-projects';

export type Loaded = ProjectData & { revision?: number };

export interface Sending {
  key: string;
  name: string;
  problem?: string;
}

export interface Told {
  text: string;
  /** Receipts that Undo puts back in the inbox. */
  undo?: string[];
}

interface Home {
  token: Token;
  projects: Project[] | null;
  /** The projects that are loaded, by slug. */
  open: Record<string, Loaded>;
  offline: boolean;
  inbox: InboxItem[];
  /** What people ask about entries in the projects that the person owns. */
  asked: OpenQuestion[];
  /** Null until they are asked for, `false` when they did not load. */
  people: People | null | false;
  sending: Sending[];
  told: Told | null;
  refresh: () => Promise<void>;
  load: (slug: string) => Promise<void>;
  loadAll: () => Promise<void>;
  save: (slug: string, change: Change) => Promise<void>;
  /** `onMoved` runs when the entry is in `to`, with whether `to` is loaded. */
  moveEntry: (slug: string, id: string, to: string, onMoved: (loaded: boolean) => void) => Promise<void>;
  /** Answers the slug of the new project. */
  /** `partOf` makes it a subcontract. */
  createProject: (name: string, partOf?: string) => Promise<string>;
  setPartOf: (slug: string, to: string | null) => Promise<void>;
  renameProject: (slug: string, name: string) => Promise<void>;
  deleteProject: (slug: string) => Promise<void>;
  send: (files: Picked[], project?: string) => void;
  sendAgain: (key: string) => void;
  forget: (key: string) => void;
  settle: (id: string, edit: InboxEdit) => Promise<InboxItem>;
  readAgain: (id: string) => Promise<void>;
  keep: (items: InboxItem[]) => Promise<number>;
  discard: (id: string) => Promise<void>;
  undo: () => Promise<void>;
  tell: (told: Told | null) => void;
  listPeople: () => Promise<People | false>;
  /** Answers the address of the link. It cannot be asked for again. */
  invite: (share: Share) => Promise<string>;
  /** Uses up a link that somebody sent, and answers the projects that it opens. */
  join: (token: string) => Promise<{ slug: string; name: string }[]>;
  changePerson: (id: string, share: Pick<Share, 'role' | 'scope'>) => Promise<void>;
  /** Ends the access of a person, or cancels a link. False when another owner still shares with them. */
  stopSharing: (id: string) => Promise<boolean>;
  review: (slug: string, answer: Answer) => Promise<void>;
}

const HomeContext = createContext<Home | null>(null);

export function useHome(): Home {
  const home = useContext(HomeContext);
  if (!home) throw new Error('useHome needs HomeProvider');
  return home;
}

export const isReady = (item: InboxItem) =>
  item.status === 'waiting' && item.questions.length === 0 && item.projectSlug !== null;

const isBusy = (item: InboxItem) => item.status === 'reading' || item.questions.some((q) => q.type === 'checking');

function sendProblem(error: unknown): string {
  if (error instanceof ServerError) {
    if (error.status === 413) return 'Larger than 10 MB';
    if (error.status === 415) return 'Not a picture or a PDF';
    if (error.status === 409) return 'The inbox is full. Save or discard some first';
  }
  return 'Not sent. Tap to try again';
}

let keys = 0;

export function HomeProvider({ token, onSignedOut, children }: { token: Token; onSignedOut: () => void; children: ReactNode }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [open, setOpen] = useState<Record<string, Loaded>>({});
  const [offline, setOffline] = useState(false);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [asked, setAsked] = useState<OpenQuestion[]>([]);
  const [people, setPeople] = useState<Home['people']>(null);
  const [sending, setSending] = useState<Sending[]>([]);
  const [told, tell] = useState<Told | null>(null);

  const out = useRef(onSignedOut);
  out.current = onSignedOut;
  const ask = useMemo(() => {
    const plain = asker(token);
    return async <T,>(path: string, body?: unknown): Promise<T> => {
      try {
        return await plain<T>(path, body);
      } catch (error) {
        if (error instanceof SignedOut || (error instanceof ServerError && error.status === 401)) out.current();
        throw error;
      }
    };
  }, [token]);

  // What is loaded, for work that runs after this render.
  const loaded = useRef<Record<string, Loaded>>({});
  const put = useCallback((slug: string, data: Loaded) => {
    loaded.current = { ...loaded.current, [slug]: data };
    setOpen(loaded.current);
  }, []);

  const drop = useCallback((slug: string) => {
    const rest = { ...loaded.current };
    delete rest[slug];
    loaded.current = rest;
    setOpen(rest);
    setProjects((list) => list?.filter((p) => p.slug !== slug) ?? null);
  }, []);

  const listProjects = useCallback(async () => {
    const { projects: all } = await ask<{ projects: Project[] }>('/api/projects');
    setProjects(all);
    return all;
  }, [ask]);

  // A save and a load of one project never overlap.
  const queues = useRef(new Map<string, Promise<unknown>>());
  const inTurn = useCallback(<T,>(slug: string, run: () => Promise<T>): Promise<T> => {
    const next = (queues.current.get(slug) ?? Promise.resolve()).catch(() => undefined).then(run);
    queues.current.set(slug, next);
    return next;
  }, []);

  const load = useCallback(
    (slug: string) =>
      inTurn(slug, async () => {
        try {
          put(slug, await ask<Loaded>(projectPath(slug)));
        } catch (error) {
          // Deleted, or not shared any more.
          if (!(error instanceof ServerError) || (error.status !== 404 && error.status !== 403)) throw error;
          drop(slug);
        }
      }),
    [ask, drop, inTurn, put],
  );

  // Changes to the inbox run one after another. A list asked for before a
  // change says nothing about what came after it.
  const changes = useRef<Promise<unknown>>(Promise.resolve());
  const changed = useRef(0);
  const change = useCallback(<T,>(run: () => Promise<T>): Promise<T> => {
    const next = changes.current.then(async () => {
      changed.current += 1;
      try {
        return await run();
      } finally {
        changed.current += 1;
      }
    });
    changes.current = next.catch(() => undefined);
    return next;
  }, []);

  // The server takes a project only once a receipt is read, so the one that
  // was picked while sharing waits here.
  const chosen = useRef<Record<string, string>>({});
  const choose = useCallback((next: Record<string, string>) => {
    chosen.current = next;
    void SecureStore.setItemAsync(CHOSEN_KEY, JSON.stringify(next));
  }, []);

  const listInbox = useCallback(async () => {
    const at = changed.current;
    const { items, questions } = await ask<{ items: InboxItem[]; questions?: OpenQuestion[] }>('/api/inbox');
    if (at !== changed.current) return;
    setInbox(items);
    setAsked(questions ?? []);
    for (const item of items) {
      const slug = chosen.current[item.id];
      if (!slug || item.status === 'reading') continue;
      const rest = { ...chosen.current };
      delete rest[item.id];
      choose(rest);
      if (item.status !== 'waiting' || item.projectSlug === slug) continue;
      const placed = await change(() => ask<InboxItem>(`/api/inbox/${item.id}`, { projectSlug: slug }));
      setInbox((list) => list.map((i) => (i.id === placed.id ? placed : i)));
    }
  }, [ask, change, choose]);

  const refresh = useCallback(async () => {
    const answers = await Promise.allSettled([listProjects(), listInbox(), ...Object.keys(loaded.current).map(load)]);
    setOffline(answers.some((answer) => answer.status === 'rejected'));
  }, [listInbox, listProjects, load]);

  useEffect(() => {
    void SecureStore.getItemAsync(CHOSEN_KEY)
      .then((text) => {
        if (text) chosen.current = { ...(JSON.parse(text) as Record<string, string>), ...chosen.current };
      })
      .finally(refresh);
    const watch = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => watch.remove();
  }, [refresh]);

  // The message about the connection goes away by itself.
  useEffect(() => {
    if (!offline) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      if (AppState.currentState !== 'background') await refresh();
      if (!stopped) timer = setTimeout(tick, OFFLINE_MS);
    };
    timer = setTimeout(tick, OFFLINE_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [offline, refresh]);

  const busy = inbox.some(isBusy);
  useEffect(() => {
    if (!busy) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      if (AppState.currentState !== 'background') await listInbox().then(() => setOffline(false), () => setOffline(true));
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [busy, listInbox]);

  const loadAll = useCallback(async () => {
    const missing = (projects ?? []).filter(({ slug }) => !loaded.current[slug]);
    const answers = await Promise.allSettled(missing.map(({ slug }) => load(slug)));
    if (answers.some((answer) => answer.status === 'rejected')) setOffline(true);
  }, [load, projects]);

  const write = useCallback(
    (slug: string, send: (from: Loaded) => Promise<Loaded>) =>
      inTurn(slug, async () => {
        const now = loaded.current[slug];
        try {
          put(slug, await send(now ?? (await ask<Loaded>(projectPath(slug)))));
        } catch (error) {
          if (!(error instanceof ServerError) || (error.status !== 409 && error.status !== 428)) throw error;
          // Somebody saved first. The change goes on top of what they saved.
          const fresh = await ask<Loaded>(projectPath(slug));
          put(slug, fresh);
          put(slug, await send(fresh));
        }
        void listProjects().catch(() => undefined);
      }),
    [ask, inTurn, listProjects, put],
  );

  const save = useCallback(
    (slug: string, apply: Change) =>
      write(slug, async (from) => {
        const next = afterChange<ProjectData>(from, apply(from));
        const { revision } = await ask<{ revision: number }>(projectPath(slug), next);
        return { ...next, revision };
      }),
    [ask, write],
  );

  const moveEntry = useCallback(
    async (slug: string, id: string, to: string, onMoved: (loaded: boolean) => void) => {
      const send = async (from: Loaded) => {
        const body = { to, revision: from.revision };
        try {
          return await ask<Moved>(movePath(slug, id), body);
        } catch (error) {
          if (error instanceof ServerError || error instanceof SignedOut) throw error;
          // The answer was lost. The server moves an entry once.
          return ask<Moved>(movePath(slug, id), body);
        }
      };
      const { from, answer } = await inTurn(slug, async () => {
        const now = loaded.current[slug] ?? (await ask<Loaded>(projectPath(slug)));
        try {
          return { from: now, answer: await send(now) };
        } catch (error) {
          if (!(error instanceof ServerError) || moveRefusal(error.status, error.body) !== 'stale') throw error;
          const fresh = await ask<Loaded>(projectPath(slug));
          put(slug, fresh);
          return { from: fresh, answer: await send(fresh) };
        }
      });
      await load(to).catch(() => setOffline(true));
      onMoved(Boolean(loaded.current[to]?.expenses.some((e) => e.id === id)));
      const left = loaded.current[slug];
      if (left) {
        const gone = new Set([id, ...answer.moved]);
        // The new revision belongs to these entries only when nothing else changed.
        const known = left.revision === from.revision && answer.moved.includes(id);
        put(slug, { ...left, expenses: left.expenses.filter((e) => !gone.has(e.id)), revision: known ? answer.revision : left.revision });
      }
      void listProjects().catch(() => undefined);
    },
    [ask, inTurn, listProjects, load, put],
  );

  const createProject = useCallback(
    async (name: string, partOf?: string) => {
      const before = new Set((await listProjects()).map((p) => p.slug));
      let slug: string;
      try {
        ({ slug } = await ask<{ slug: string }>('/api/projects', { name, partOf }));
      } catch (error) {
        if (error instanceof ServerError || error instanceof SignedOut) throw error;
        // The answer can be lost after the project was made. A second one with
        // the same name must not follow.
        const made = (await listProjects()).find((p) => p.name === name && !before.has(p.slug));
        if (!made) throw error;
        ({ slug } = made);
      }
      await Promise.allSettled([listProjects(), load(slug)]);
      return slug;
    },
    [ask, listProjects, load],
  );

  const setPartOf = useCallback(
    async (slug: string, to: string | null) => {
      const send = () => ask(partOfPath(slug), { to });
      await send().catch((error: unknown) => {
        if (error instanceof ServerError || error instanceof SignedOut) throw error;
        // The answer was lost. The same request again changes nothing.
        return send();
      });
      setProjects((list) => list?.map((p) => (p.slug === slug ? { ...p, partOf: to } : p)) ?? null);
    },
    [ask],
  );

  const renameProject = useCallback(
    (slug: string, name: string) =>
      write(slug, async (from) => {
        const kept = await ask<{ name: string; revision: number }>(`/api/projects/${slug}/rename`, { name, revision: from.revision });
        return { ...from, name: kept.name, revision: kept.revision };
      }),
    [ask, write],
  );

  const deleteProject = useCallback(
    async (slug: string) => {
      const name = loaded.current[slug]?.name ?? 'The project';
      await inTurn(slug, async () => {
        try {
          await ask(`/api/projects/${slug}/delete`, {});
        } catch (error) {
          // Gone already is what was asked for.
          if (!(error instanceof ServerError) || error.status !== 404) throw error;
        }
        drop(slug);
      });
      tell({ text: `Deleted ${name}` });
      // A receipt in the inbox can have pointed to it.
      void listInbox().catch(() => undefined);
    },
    [ask, drop, inTurn, listInbox],
  );

  const listPeople = useCallback(async () => {
    const found = await ask<unknown>('/api/people').then((answer) => isPeople(answer) && answer, () => false as const);
    setPeople(found);
    return found;
  }, [ask]);

  const invite = useCallback(
    async (share: Share) => {
      const { url } = await ask<{ url: string }>('/api/invites', inviteBody(share));
      void listPeople();
      return url;
    },
    [ask, listPeople],
  );

  const join = useCallback(
    async (token: string) => {
      try {
        return (await ask<{ projects: { slug: string; name: string }[] }>('/api/invites/accept', { token })).projects;
      } finally {
        // Also after an error: the answer can get lost when the link did work.
        void refresh();
      }
    },
    [ask, refresh],
  );

  const changePerson = useCallback(
    async (id: string, share: Pick<Share, 'role' | 'scope'>) => {
      await ask(personPath(id), changeBody(share));
      await listPeople();
    },
    [ask, listPeople],
  );

  const stopSharing = useCallback(
    async (id: string) => {
      const { stopped } = await ask<{ stopped: boolean }>(personPath(id), { stop: true });
      await listPeople();
      return stopped;
    },
    [ask, listPeople],
  );

  const review = useCallback(
    async (slug: string, answer: Answer) => {
      const said = await change(() => ask<Review>(reviewsPath(slug), answer));
      const now = loaded.current[slug];
      if (now) put(slug, { ...now, reviews: withReview(now.reviews, said) });
      void listInbox().catch(() => undefined);
    },
    [ask, change, listInbox, put],
  );

  const waiting = useRef(new Map<string, { file: Picked; project?: string }>());
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const sendOne = useCallback(
    (key: string) => {
      // One at a time: a phone connection sends them no faster together.
      line.current = line.current.then(async () => {
        const what = waiting.current.get(key);
        if (!what) return;
        try {
          const contentBase64 = await within(READ_MS, readForSending(what.file));
          const item = await change(() => ask<InboxItem>('/api/inbox', { originalName: what.file.name, contentBase64 }));
          if (what.project) choose({ ...chosen.current, [item.id]: what.project });
          setInbox((list) => [...list.filter((i) => i.id !== item.id), item]);
          waiting.current.delete(key);
          setSending((list) => list.filter((one) => one.key !== key));
        } catch (error) {
          setSending((list) => list.map((one) => (one.key === key ? { ...one, problem: sendProblem(error) } : one)));
        }
      });
    },
    [ask, change, choose],
  );

  const send = useCallback(
    (files: Picked[], project?: string) => {
      const fresh = files.map((file) => {
        const key = `send-${++keys}`;
        waiting.current.set(key, { file, project });
        return { key, name: file.name };
      });
      setSending((list) => [...list, ...fresh]);
      fresh.forEach(({ key }) => sendOne(key));
    },
    [sendOne],
  );

  const sendAgain = useCallback(
    (key: string) => {
      setSending((list) => list.map((one) => (one.key === key ? { key: one.key, name: one.name } : one)));
      sendOne(key);
    },
    [sendOne],
  );

  const forget = useCallback((key: string) => {
    waiting.current.delete(key);
    setSending((list) => list.filter((one) => one.key !== key));
  }, []);

  const settle = useCallback(
    async (id: string, body: InboxEdit) => {
      const item = await change(() => ask<InboxItem>(`/api/inbox/${id}`, body));
      setInbox((list) => list.map((i) => (i.id === id ? item : i)));
      // What is asked about one receipt can depend on another.
      void listInbox().catch(() => undefined);
      return item;
    },
    [ask, change, listInbox],
  );

  const readAgain = useCallback(
    async (id: string) => {
      const item = await change(() => ask<InboxItem>(`/api/inbox/${id}/retry`, {}));
      setInbox((list) => list.map((i) => (i.id === id ? item : i)));
    },
    [ask, change],
  );

  const reload = useCallback(
    (slugs: string[]) => {
      for (const slug of new Set(slugs)) if (loaded.current[slug]) void load(slug).catch(() => setOffline(true));
      void listProjects().catch(() => undefined);
    },
    [listProjects, load],
  );

  const keep = useCallback(
    async (items: InboxItem[]) => {
      const asked = items.flatMap(({ id, projectSlug }) => (projectSlug ? [{ id, projectSlug }] : []));
      let saved: string[] = [];
      try {
        const { results } = await change(() => ask<{ results: { id: string; saved?: boolean }[] }>('/api/inbox/save', { items: asked }));
        saved = results.filter((one) => one.saved).map((one) => one.id);
        setInbox((list) => list.filter((i) => !saved.includes(i.id)));
      } finally {
        // When the answer is lost, the list tells what was saved.
        void listInbox().catch(() => setOffline(true));
        reload(asked.map((one) => one.projectSlug));
      }
      const left = asked.length - saved.length;
      if (saved.length) tell({ text: `Saved ${saved.length}${left ? `, ${left} still need a look` : ''}`, undo: saved });
      return saved.length;
    },
    [ask, change, listInbox, reload],
  );

  const discard = useCallback(
    async (id: string) => {
      await change(() => ask(`/api/inbox/${id}/discard`, {}));
      setInbox((list) => list.filter((i) => i.id !== id));
      tell({ text: 'Discarded', undo: [id] });
      void listInbox().catch(() => undefined);
    },
    [ask, change, listInbox],
  );

  const undo = useCallback(async () => {
    const ids = told?.undo ?? [];
    tell(null);
    let problem = '';
    // Last first: a payment has to go before the bill it was linked to.
    for (const id of [...ids].reverse()) {
      try {
        await change(() => ask(`/api/inbox/${id}/restore`, {}));
      } catch (error) {
        problem = error instanceof ServerError && error.status === 409 ? 'Changed since then, so it stays' : 'Not undone. Try again';
      }
    }
    if (problem) tell({ text: problem });
    void listInbox().catch(() => undefined);
    reload(Object.keys(loaded.current));
  }, [ask, change, listInbox, reload, told]);

  const home = useMemo<Home>(
    () => ({ token, projects, open, offline, inbox, asked, people, sending, told, refresh, load, loadAll, save, moveEntry, createProject, setPartOf, renameProject, deleteProject, send, sendAgain, forget, settle, readAgain, keep, discard, undo, tell, listPeople, invite, join, changePerson, stopSharing, review }),
    [token, projects, open, offline, inbox, asked, people, sending, told, refresh, load, loadAll, save, moveEntry, createProject, setPartOf, renameProject, deleteProject, send, sendAgain, forget, settle, readAgain, keep, discard, undo, listPeople, invite, join, changePerson, stopSharing, review],
  );
  return <HomeContext.Provider value={home}>{children}</HomeContext.Provider>;
}
