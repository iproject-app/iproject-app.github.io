import { useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { Link, useParams } from 'react-router-dom';
import { mainButton, plainButton } from '../components/buttons';
import { useTranslation, type TranslationKey } from '../i18n';
import { ApiError, useApi } from '../lib/api';

const REFUSED: Record<number, TranslationKey> = { 409: 'join.own', 410: 'join.used' };

/** Where a link that shares projects leads. It is used up by a tap, so that
 *  the person sees first which account gets the projects. */
export function Join() {
  const { token = '' } = useParams<{ token: string }>();
  const { t } = useTranslation();
  const { isAuthenticated, isLoading, user, loginWithRedirect } = useAuth0();
  const api = useApi();
  const [opened, setOpened] = useState<{ slug: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<TranslationKey | null>(null);
  const inside = isAuthenticated || import.meta.env.VITE_E2E === 'true';
  // Auth0 comes back to the front page, and the app returns here from there.
  const signIn = (another?: boolean) =>
    void loginWithRedirect({
      appState: { returnTo: window.location.pathname },
      ...(another ? { authorizationParams: { prompt: 'login' as const } } : {}),
    });
  const accept = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const { projects } = await api<{ projects: { slug: string; name: string }[] }>('/api/invites/accept', { method: 'POST', body: { token } });
      setOpened(projects);
    } catch (error) {
      setProblem((error instanceof ApiError && REFUSED[error.status]) || 'people.failed');
    } finally {
      setBusy(false);
    }
  };
  const account = user?.email ?? user?.name;
  const over = problem === 'join.own' || problem === 'join.used';
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-12 sm:py-20">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{t(opened ? 'join.done' : 'join.title')}</h1>
      {opened ? (
        <>
          <ul className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            {opened.map(({ slug, name }) => <li key={slug} className="border-b border-slate-200 p-4 font-medium text-slate-900 last:border-b-0">{name}</li>)}
          </ul>
          <Link to="/" className={mainButton}>{t('join.go')}</Link>
          <p className="text-sm text-slate-600">{t('join.phone')}</p>
        </>
      ) : (
        <>
          {problem && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{t(problem)}</p>}
          {isLoading ? (
            <p className="text-sm text-slate-500">{t('join.loading')}</p>
          ) : over ? (
            <Link to="/" className={mainButton}>{t('join.mine')}</Link>
          ) : inside ? (
            <>
              {account && <p className="break-words text-slate-600">{t('join.as', { account })}</p>}
              <button type="button" disabled={busy} onClick={() => void accept()} className={mainButton}>{t(busy ? 'join.opening' : 'join.accept')}</button>
              <button type="button" disabled={busy} onClick={() => signIn(true)} className={plainButton}>{t('join.another')}</button>
            </>
          ) : (
            <>
              <p className="text-slate-600">{t('join.signInFirst')}</p>
              <button type="button" onClick={() => signIn()} className={mainButton}>{t('join.signIn')}</button>
            </>
          )}
        </>
      )}
    </div>
  );
}
