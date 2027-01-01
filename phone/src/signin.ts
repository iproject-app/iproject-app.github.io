import { AuthRequest, exchangeCodeAsync, fetchUserInfoAsync, refreshAsync, revokeAsync, TokenError, type TokenResponse } from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';

const DOMAIN = 'https://dev-ngomqe3vh6l2mszt.us.auth0.com';
const CLIENT = 'Yjr89K4RRjQCWnQ9yMlomjWXOVnxoM38';
const AUDIENCE = 'https://api.iproject.app';
export const RETURN_TO = 'app.iproject.phone://auth';
const KEY = 'session';
const ASK_KEY = 'ask-who';
const WHO_KEY = 'who';
const EARLY_MS = 60_000;

const auth0 = {
  authorizationEndpoint: `${DOMAIN}/authorize`,
  tokenEndpoint: `${DOMAIN}/oauth/token`,
  revocationEndpoint: `${DOMAIN}/oauth/revoke`,
  userInfoEndpoint: `${DOMAIN}/userinfo`,
};

interface Session {
  access: string;
  refresh?: string;
  until: number;
}

/** There is no session, or the server of the sign-in ended it. */
export class SignedOut extends Error {}

let session: Session | null = null;
let refreshing: Promise<string> | null = null;

async function keep(answer: TokenResponse, before?: string): Promise<Session> {
  session = {
    access: answer.accessToken,
    refresh: answer.refreshToken ?? before,
    until: Date.now() + (answer.expiresIn ?? 3600) * 1000,
  };
  await SecureStore.setItemAsync(KEY, JSON.stringify(session));
  return session;
}

/** True when a session from an earlier time can still be used. */
export async function recall(): Promise<boolean> {
  const text = await SecureStore.getItemAsync(KEY);
  session = text ? (JSON.parse(text) as Session) : null;
  return session !== null && (Boolean(session.refresh) || session.until > Date.now() + EARLY_MS);
}

/** False when the person closed the page. */
export async function signIn(): Promise<boolean> {
  const askWho = await SecureStore.getItemAsync(ASK_KEY);
  const request = new AuthRequest({
    clientId: CLIENT,
    redirectUri: RETURN_TO,
    scopes: ['openid', 'profile', 'email', 'offline_access'],
    extraParams: { audience: AUDIENCE, ...(askWho ? { prompt: 'login' } : {}) },
  });
  const answer = await request.promptAsync(auth0);
  if (answer.type === 'cancel' || answer.type === 'dismiss') return false;
  if (answer.type !== 'success' || !answer.params.code) throw new Error('The sign-in failed');
  await keep(
    await exchangeCodeAsync(
      {
        clientId: CLIENT,
        code: answer.params.code,
        redirectUri: RETURN_TO,
        extraParams: { code_verifier: request.codeVerifier ?? '' },
      },
      auth0,
    ),
  );
  await SecureStore.deleteItemAsync(ASK_KEY);
  await SecureStore.deleteItemAsync(WHO_KEY);
  return true;
}

export async function signOut(): Promise<void> {
  const refresh = session?.refresh;
  session = null;
  await SecureStore.deleteItemAsync(KEY);
  await SecureStore.deleteItemAsync(WHO_KEY);
  await SecureStore.setItemAsync(ASK_KEY, '1');
  if (refresh) await revokeAsync({ clientId: CLIENT, token: refresh }, auth0).catch(() => undefined);
}

async function renew(refresh: string): Promise<string> {
  try {
    const answer = await refreshAsync({ clientId: CLIENT, refreshToken: refresh }, auth0);
    return (await keep(answer, refresh)).access;
  } catch (error) {
    // Without a connection the session is still good.
    if (!(error instanceof TokenError)) throw error;
    session = null;
    await SecureStore.deleteItemAsync(KEY);
    throw new SignedOut();
  }
}

export async function accessToken(): Promise<string> {
  if (!session) throw new SignedOut();
  if (session.until > Date.now() + EARLY_MS) return session.access;
  if (!session.refresh) throw new SignedOut();
  // A refresh token works once, so callers share one renewal.
  refreshing ??= renew(session.refresh).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export interface Who {
  name: string;
  email: string;
}

/** Who signed in. Asked once, and then kept, so that it is there without a
 *  connection. */
export async function who(): Promise<Who> {
  const kept = await SecureStore.getItemAsync(WHO_KEY);
  if (kept) return JSON.parse(kept) as Who;
  const info = await fetchUserInfoAsync({ accessToken: await accessToken() }, auth0);
  const email = String(info.email ?? '');
  const name = String(info.name ?? '');
  // The name of somebody with a password is their email.
  const found = { name: name === email ? '' : name, email };
  if (!session) throw new SignedOut();
  await SecureStore.setItemAsync(WHO_KEY, JSON.stringify(found));
  return found;
}
