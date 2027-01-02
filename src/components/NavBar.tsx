import { Link, NavLink } from 'react-router-dom';
import { useAuth0 } from '@auth0/auth0-react';
import { useInbox } from '../lib/inbox';
import { usePeople } from '../lib/usePeople';
import { useTranslation } from '../i18n';

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition hover:bg-slate-100 sm:h-10 sm:flex-none ${
    isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-600'
  }`;

export function NavBar() {
  const { isAuthenticated, user, logout } = useAuth0();
  const { t, language, setLanguage } = useTranslation();
  const inbox = useInbox();
  const { available: shares } = usePeople();
  const waiting = inbox.items.length + inbox.asked.length;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur supports-[backdrop-filter]:bg-white/70">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
        <Link to="/" className="flex min-h-11 items-center gap-2">
          <img
            src="/logo.png"
            alt="iproject.app"
            className="h-9 w-auto sm:h-10"
          />
          <span className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
            iproject<span className="text-brand-600">.app</span>
          </span>
        </Link>

        {inbox.available && (
          <nav className="order-last flex w-full gap-1 sm:order-none sm:ml-2 sm:w-auto">
            <NavLink to="/" end className={tabClass}>
              {t('nav.projects')}
            </NavLink>
            <NavLink to="/inbox" className={tabClass}>
              {t('nav.inbox')}
              {waiting > 0 && (
                <span
                  aria-label={t('nav.inboxCount', { count: waiting })}
                  className="min-w-5 rounded-full bg-brand-600 px-1.5 text-center text-xs leading-5 tabular-nums text-white"
                >
                  {waiting}
                </span>
              )}
            </NavLink>
            {shares && (
              <NavLink to="/people" className={tabClass}>
                {t('nav.people')}
              </NavLink>
            )}
          </nav>
        )}

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            aria-label={t('nav.languageLabel')}
            onClick={() => setLanguage(language === 'en' ? 'pt' : 'en')}
            className="inline-flex h-11 min-w-[2.75rem] items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold uppercase tracking-wide text-slate-700 shadow-sm transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            {language === 'en' ? 'EN' : 'PT'}
          </button>

          {isAuthenticated && user && (
            <>
              {user.picture && (
                <img
                  src={user.picture}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-full ring-2 ring-white"
                />
              )}
              <span className="hidden max-w-[14rem] truncate text-sm text-slate-600 sm:inline">
                {user.email}
              </span>
              <button
                type="button"
                onClick={() =>
                  logout({ logoutParams: { returnTo: window.location.origin } })
                }
                className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              >
                {t('nav.logout')}
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
