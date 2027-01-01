import type { InboxEdit } from '../../src/lib/inboxItem';

/** The address is built into the app. Another one is only for trying it out. */
export const SERVER = (process.env.EXPO_PUBLIC_SERVER ?? 'https://api.iproject.app').replace(/\/$/, '');

/** A server on this computer runs without sign-in. */
export const SIGNS_IN = !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(SERVER);

export class ServerError extends Error {
  status: number;
  /** What the server said, when it was JSON. */
  body: unknown;
  constructor(status: number, body?: unknown) {
    super(`The server answered ${status}`);
    this.status = status;
    this.body = body;
  }
}

const WAIT_MS = 30_000;
const AT_ONCE_MS = 5_000;

export type Token = () => Promise<string | null>;
export type Ask = <T>(path: string, body?: unknown) => Promise<T>;

export async function headers(token: Token): Promise<Record<string, string>> {
  const value = await token();
  return value ? { Authorization: `Bearer ${value}` } : {};
}

/** GET without a body, POST with one. */
export function asker(token: Token): Ask {
  return async <T,>(path: string, body?: unknown): Promise<T> => {
    const sent = { ...(await headers(token)), 'Content-Type': 'application/json' };
    const once = async (): Promise<T> => {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), WAIT_MS);
      try {
        const response = await fetch(`${SERVER}${path}`, {
          method: body === undefined ? 'GET' : 'POST',
          headers: sent,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: stop.signal,
        });
        if (!response.ok) throw new ServerError(response.status, await response.json().catch(() => undefined));
        return (await response.json()) as T;
      } finally {
        clearTimeout(timer);
      }
    };
    const began = Date.now();
    try {
      return await once();
    } catch (error) {
      // The phone closes connections while the app is away, so the first request
      // after that can fail at once. A change is not repeated: it may have arrived.
      if (body !== undefined || error instanceof ServerError || Date.now() - began > AT_ONCE_MS) throw error;
      return once();
    }
  };
}

export const projectPath = (slug: string) => `/api/data?project=${encodeURIComponent(slug)}`;
export const receiptPath = (slug: string, name: string) =>
  `/receipts/${encodeURIComponent(name)}?project=${encodeURIComponent(slug)}`;
export const inboxFilePath = (id: string) => `/api/inbox/${id}/file`;
export type { InboxEdit };
