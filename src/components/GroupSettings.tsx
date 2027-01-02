import { canBePart, canHold, partsOf } from '../lib/subcontracts';
import { nameOf, whoGains } from '../lib/people';
import type { Project } from '../lib/types';
import { usePeople } from '../lib/usePeople';
import { useTranslation } from '../i18n';

/** Where a project belongs, before it is saved. */
export interface Grouping {
  /** The project that this one is a subcontract of, or "". */
  partOf: string;
  /** The subcontracts of this one. */
  parts: string[];
}

export const groupingOf = (projects: Project[], slug: string): Grouping => ({
  partOf: projects.find((p) => p.slug === slug)?.partOf ?? '',
  parts: partsOf(projects, slug).map((p) => p.slug),
});

/** What has to change on the server to get from one to the other. */
export function groupingChanges(slug: string, before: Grouping, after: Grouping): [slug: string, to: string | null][] {
  const own: [string, string | null][] = before.partOf === after.partOf ? [] : [[slug, after.partOf || null]];
  const out = before.parts.filter((p) => !after.parts.includes(p)).map((p): [string, null] => [p, null]);
  const into = after.parts.filter((p) => !before.parts.includes(p)).map((p): [string, string] => [p, slug]);
  // A project that gets a parent must be empty first, and one that gets
  // subcontracts must have no parent.
  return after.partOf ? [...out, ...own] : [...own, ...out, ...into];
}

interface Props {
  slug: string;
  projects: Project[];
  value: Grouping;
  onChange: (next: Grouping) => void;
  disabled: boolean;
}

export function GroupSettings({ slug, projects, value, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const { people } = usePeople();
  const moves = groupingChanges(slug, groupingOf(projects, slug), value).filter(([, to]) => to);
  const gain = people ? whoGains(people.people, moves) : [];
  const holders = canHold(projects, slug);
  const offered = canBePart(projects, slug);
  return (
    <div className="flex flex-col gap-4 text-sm">
      {!value.parts.length && holders.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className="font-medium text-slate-700">{t('parts.partOf')}</span>
          <select
            value={value.partOf}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, partOf: event.target.value })}
            className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
          >
            <option value="">{t('parts.none')}</option>
            {holders.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
        </label>
      )}
      {!value.partOf && offered.length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="font-medium text-slate-700">{t('parts.title')}</legend>
          <div className="mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-300 bg-white">
            {offered.map((p) => {
              const on = value.parts.includes(p.slug);
              return (
                <label key={p.slug} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-slate-100 px-3 last:border-b-0 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={disabled}
                    onChange={() => onChange({ ...value, parts: on ? value.parts.filter((one) => one !== p.slug) : [...value.parts, p.slug] })}
                    className="h-4 w-4 accent-brand-600"
                  />
                  <span className="text-slate-900">{p.name}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <p aria-live="polite" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 empty:hidden">
        {gain.length > 0
          ? t('people.gain', { names: gain.map(({ person, role }) => `${nameOf(person) ?? t('people.someone')} (${t(`role.${role}`)})`).join(', ') })
          : people === false && moves.length > 0 ? t('people.gainUnknown') : null}
      </p>
    </div>
  );
}
