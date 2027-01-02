import { useState, type FormEvent } from 'react';
import { useTranslation } from '../i18n';
import { isEmpty, isIncluded, nameOf, owned, scopeOf, togglePick, type Given, type Link, type Person, type Scope } from '../lib/people';
import { fullName, grouped, shortName } from '../lib/subcontracts';
import type { Project } from '../lib/types';
import { usePeople } from '../lib/usePeople';
import { endButton, mainButton, plainButton, surelyEndButton } from './buttons';
import { Dialog } from './Dialog';

const ROLES: Given[] = ['member', 'reviewer'];
const box = 'rounded-lg border border-slate-300 bg-white';
const line = 'flex min-h-12 cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2 last:border-b-0 hover:bg-slate-50';

interface Props {
  projects: Project[];
  /** Without one of these it is for somebody new. */
  person?: Person;
  /** A link that nobody opened. Saving makes a new one instead. */
  link?: Link;
  onClose: () => void;
}

/** Says who gets which projects, and then gives the link to send. */
export function ShareDialog({ projects, person, link, onClose }: Props) {
  const { t } = useTranslation();
  const { invite, change, stop } = usePeople();
  const of = person ?? link;
  const mine = owned(projects);
  const [name, setName] = useState(link?.name ?? '');
  const [role, setRole] = useState<Given | null>(() => (!of ? 'member' : of.role === 'owner' ? null : of.role));
  const [scope, setScope] = useState<Scope>(() => {
    if (!of) return { all: false, slugs: [] };
    const now = scopeOf(of, projects);
    return { ...now, slugs: now.slugs.filter((slug) => mine.some((p) => p.slug === slug)) };
  });
  const [url, setUrl] = useState('');
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const called = (person && nameOf(person)) || name.trim() || t('people.someone');

  const run = async (what: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await what();
    } catch {
      setProblem(t('people.failed'));
    } finally {
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!person && !name.trim()) return setProblem(t('people.needsName'));
    if (!role) return setProblem(t('people.needsRole'));
    if (isEmpty(scope)) return setProblem(t('people.needsProject'));
    void run(async () => {
      if (!person) return setUrl(await invite({ name, role, scope, replaces: link?.id }));
      await change(person.id, { role, scope });
      onClose();
    });
  };
  const end = () =>
    void run(async () => {
      if (of && !(await stop(of.id))) return setProblem(t('people.stillShared', { name: called }));
      onClose();
    });

  if (url) return <SendLink url={url} name={called} onClose={onClose} />;
  return (
    <Dialog title={person ? called : t('people.share')} onClose={onClose}>
      <form onSubmit={save} noValidate className="flex flex-col gap-4 text-sm">
        {person ? null : (
          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-700">{t('people.who')}</span>
            <input
              value={name}
              maxLength={120}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
              className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
          </label>
        )}
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium text-slate-700">{t('people.role')}</legend>
          <div className={box}>
            {ROLES.map((one) => (
              <label key={one} className={line}>
                <input type="radio" name="role" checked={role === one} onChange={() => setRole(one)} className="h-4 w-4 accent-brand-600" />
                <span>
                  <span className="block font-medium text-slate-900">{t(`role.${one}`)}</span>
                  <span className="block text-slate-500">{t(`role.${one}Can`)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium text-slate-700">{t('people.which')}</legend>
          <div className={`${box} max-h-72 overflow-y-auto`}>
            <label className={line}>
              <input type="checkbox" checked={scope.all} onChange={() => setScope({ ...scope, all: !scope.all })} className="h-4 w-4 accent-brand-600" />
              <span className="font-medium text-slate-900">{t('people.all')}</span>
            </label>
            {scope.all ? null : grouped(mine).flatMap(({ project, parts }) => [project, ...parts].map((one) => {
              const inside = one !== project;
              const included = isIncluded(scope, mine, one.slug);
              return (
                <label key={one.slug} className={`${line} ${inside ? 'pl-9' : ''}`}>
                  <input
                    type="checkbox"
                    aria-label={fullName(one, projects)}
                    checked={included || scope.slugs.includes(one.slug)}
                    disabled={included}
                    onChange={() => setScope(togglePick(scope, mine, one.slug))}
                    className="h-4 w-4 accent-brand-600"
                  />
                  <span>
                    <span className="block text-slate-900">{inside ? shortName(one.name, project.name) : fullName(one, projects)}</span>
                    {parts.length && !inside ? <span className="block text-slate-500">{t('people.withParts')}</span> : null}
                  </span>
                </label>
              );
            }))}
          </div>
        </fieldset>
        {problem && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">{problem}</p>}
        {ending ? (
          <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
            <p>{t(person ? 'people.stopSure' : 'people.cancelSure', { name: called })}</p>
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={end} className={surelyEndButton}>{t(person ? 'people.stop' : 'people.cancelLink')}</button>
              <button type="button" disabled={busy} onClick={() => setEnding(false)} className={plainButton}>{t('people.keep')}</button>
            </div>
          </div>
        ) : (
          <footer className="flex flex-wrap items-center justify-end gap-2">
            {of && <button type="button" disabled={busy} onClick={() => setEnding(true)} className={`${endButton} mr-auto`}>{t(person ? 'people.stop' : 'people.cancelLink')}</button>}
            <button type="submit" disabled={busy} className={mainButton}>{t(busy ? 'add.saving' : person ? 'edit.save' : link ? 'people.newLink' : 'people.makeLink')}</button>
          </footer>
        )}
      </form>
    </Dialog>
  );
}

function SendLink({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState<boolean | null>(null);
  const copy = () => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false));
  return (
    <Dialog title={t('people.linkFor', { name })} onClose={onClose}>
      <p className="text-sm text-slate-600">{t('people.linkWorks')}</p>
      <input readOnly value={url} aria-label={t('people.link')} onFocus={(event) => event.target.select()} className="h-11 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-700" />
      <p aria-live="polite" className="text-sm text-slate-600 empty:hidden">{copied === null ? null : t(copied ? 'people.copied' : 'people.notCopied')}</p>
      <footer className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => void copy()} className={plainButton}>{t('people.copy')}</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(t('people.message', { url }))}`} target="_blank" rel="noreferrer" className={mainButton}>{t('people.whatsapp')}</a>
      </footer>
    </Dialog>
  );
}
