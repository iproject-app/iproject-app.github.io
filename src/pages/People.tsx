import { useEffect, useState } from 'react';
import { Banner } from '../components/Banner';
import { mainButton } from '../components/buttons';
import { ShareDialog } from '../components/ShareDialog';
import { useTranslation } from '../i18n';
import { daysLeft, nameOf, namesIn, type Link, type Person } from '../lib/people';
import { useProjects } from '../lib/projects';
import { usePeople } from '../lib/usePeople';

/** Who can open the projects of the person, and the links on their way. */
export function People() {
  const { t } = useTranslation();
  const { people, available, refresh } = usePeople();
  const { projects } = useProjects();
  const [open, setOpen] = useState<{ person?: Person; link?: Link } | null>(null);
  useEffect(() => void refresh(), [refresh]);

  const which = (of: Person | Link) => (of.allProjects ? t('people.all') : namesIn(of, projects ?? []).join(', '));
  const row = (key: string, name: string, note: string, asks: boolean, role: string, where: string, action: string, onOpen: () => void) => (
    <li key={key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-slate-200 p-4 last:border-b-0 sm:grid-cols-[2fr_1fr_3fr_10rem] sm:px-5">
      <div className="min-w-0">
        <p className="truncate font-medium text-slate-900">{name}</p>
        <p className={`text-sm ${asks ? 'font-medium text-amber-700' : 'truncate text-slate-500'}`}>{note}</p>
      </div>
      <p className="text-sm text-slate-700 max-sm:col-start-1">{role}</p>
      <p className="text-sm text-slate-700 max-sm:col-start-1">{where}</p>
      <button type="button" onClick={onOpen} aria-label={`${action}: ${name}`} className="h-11 justify-self-end rounded-lg px-3 text-sm font-medium text-brand-700 hover:bg-slate-100 max-sm:col-start-2 max-sm:row-start-1">
        {action}
      </button>
    </li>
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{t('people.title')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('people.subtitle')}</p>
        </div>
        {available && projects && (
          <button type="button" onClick={() => setOpen({})} className={mainButton}>{t('people.shareWith')}</button>
        )}
      </header>
      <section className="mt-6">
        {people === null && <Banner>{t('people.loading')}</Banner>}
        {people === false && <Banner variant={available ? 'error' : 'muted'}>{t(available ? 'people.notLoaded' : 'people.ownNothing')}</Banner>}
        {people && !people.people.length && !people.links.length && <Banner>{t('people.nobody')}</Banner>}
        {people && projects && people.people.length + people.links.length > 0 && (
          <ul className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            {people.people.map((person) =>
              row(person.id, nameOf(person) ?? t('people.someone'), person.name ? person.email ?? '' : '', false, t(person.role ? `role.${person.role}` : 'role.mixed'), which(person), t('people.change'), () => setOpen({ person })),
            )}
            {people.links.map((link) => {
              const left = daysLeft(link);
              const note = link.expired ? t('people.expired') : t(left === 1 ? 'people.waitingOne' : 'people.waiting', { count: left });
              return row(link.id, link.name, note, true, t(`role.${link.role}`), which(link), t('people.newLink'), () => setOpen({ link }));
            })}
          </ul>
        )}
      </section>
      {open && projects && <ShareDialog projects={projects} {...open} onClose={() => setOpen(null)} />}
    </div>
  );
}
