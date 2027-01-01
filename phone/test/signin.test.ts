const mockKept = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockKept.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockKept.set(key, value),
  deleteItemAsync: async (key: string) => void mockKept.delete(key),
}));
const mockRefresh = jest.fn();
const mockInfo = jest.fn();
jest.mock('expo-auth-session', () => ({
  AuthRequest: class {},
  TokenError: class TokenError extends Error {},
  exchangeCodeAsync: jest.fn(),
  refreshAsync: (...all: unknown[]) => mockRefresh(...all),
  revokeAsync: jest.fn(async () => true),
  fetchUserInfoAsync: (...all: unknown[]) => mockInfo(...all),
}));
import { TokenError } from 'expo-auth-session';
import { accessToken, recall, SignedOut, signOut, who } from '../src/signin';

const keep = (until: number, refresh: string | undefined = 'r1') => mockKept.set('session', JSON.stringify({ access: 'a1', refresh, until }));
beforeEach(() => {
  mockKept.clear();
  mockRefresh.mockReset();
});

test('a session that is still good is used as it is', async () => {
  keep(Date.now() + 3_600_000);
  expect(await recall()).toBe(true);
  expect(await accessToken()).toBe('a1');
  expect(mockRefresh).not.toHaveBeenCalled();
});

test('callers at the same time share one renewal, and the new refresh token is kept', async () => {
  keep(Date.now());
  await recall();
  mockRefresh.mockResolvedValue({ accessToken: 'a2', refreshToken: 'r2', expiresIn: 3600 });
  expect(await Promise.all([accessToken(), accessToken(), accessToken()])).toEqual(['a2', 'a2', 'a2']);
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  expect(JSON.parse(mockKept.get('session') ?? '{}')).toMatchObject({ access: 'a2', refresh: 'r2' });
});

test('no connection does not sign anybody out', async () => {
  keep(Date.now());
  await recall();
  mockRefresh.mockRejectedValue(new Error('offline'));
  await expect(accessToken()).rejects.toThrow('offline');
  expect(mockKept.has('session')).toBe(true);
});

test('a refresh token that is refused ends the session', async () => {
  keep(Date.now());
  await recall();
  mockRefresh.mockRejectedValue(new (TokenError as unknown as new () => Error)());
  await expect(accessToken()).rejects.toThrow(SignedOut);
  expect(mockKept.has('session')).toBe(false);
});

test('signing out forgets the session', async () => {
  keep(Date.now() + 3_600_000);
  await recall();
  await signOut();
  expect(await recall()).toBe(false);
  await expect(accessToken()).rejects.toThrow(SignedOut);
});

test('who signed in is asked once, and forgotten at sign-out', async () => {
  keep(Date.now() + 3_600_000);
  await recall();
  mockInfo.mockResolvedValue({ name: 'ana@example.com', email: 'ana@example.com' });
  expect(await who()).toEqual({ name: '', email: 'ana@example.com' });
  await who();
  expect(mockInfo).toHaveBeenCalledTimes(1);
  await signOut();
  expect(mockKept.has('who')).toBe(false);
});
