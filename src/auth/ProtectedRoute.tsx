import type { ReactNode } from 'react';
import { useAuth0, withAuthenticationRequired } from '@auth0/auth0-react';
import { mainButton } from '../components/buttons';
import { useTranslation } from '../i18n';

function Loading() {
  return (
    <div className="flex h-full min-h-[50vh] items-center justify-center px-4">
      <div className="text-sm text-slate-500">Loading…</div>
    </div>
  );
}

interface Props {
  children: ReactNode;
}

const Gate = ({ children }: Props) => <>{children}</>;

const Authenticated = withAuthenticationRequired(Gate, {
  onRedirecting: () => <Loading />,
});

/** Auth0 sent the person back without signing them in. Going there again by
 *  itself would bring them back here, over and over. */
function Refused() {
  const { t } = useTranslation();
  const { loginWithRedirect } = useAuth0();
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-20">
      <p role="alert" className="text-slate-700">{t('signin.refused')}</p>
      <button type="button" onClick={() => void loginWithRedirect({ authorizationParams: { prompt: 'login' } })} className={mainButton}>
        {t('signin.again')}
      </button>
    </div>
  );
}

/** Auth-gated route. In E2E mode (VITE_E2E=true) the auth check is bypassed
 *  so Playwright can drive the UI without a real Auth0 session. */
export function ProtectedRoute({ children }: Props) {
  const { error, isAuthenticated } = useAuth0();
  if (import.meta.env.VITE_E2E === 'true') {
    return <>{children}</>;
  }
  if (error && !isAuthenticated) return <Refused />;
  return <Authenticated>{children}</Authenticated>;
}
