import { useProjects } from '../lib/projects';
import { useTranslation } from '../i18n';
import { ProjectSelect } from './ProjectSelect';

const NEW = ':new';

/** Where an entry goes. A `name` is a project that does not exist yet. */
export type Target = { slug: string } | { name: string };

interface Props {
  current: { slug: string; name: string };
  target: Target;
  onChange: (next: Target) => void;
  /** What the move does to the project that the entry leaves. */
  effect: string | null;
}

export function MoveField({ current, target, onChange, effect }: Props) {
  const { t } = useTranslation();
  const { projects } = useProjects();
  const mine = projects?.find((p) => p.slug === current.slug);
  if (mine?.role === 'reviewer') return null;
  const known = projects?.filter((p) => p.role !== 'reviewer') ?? [];
  const listed = mine ? known : [{ ...current, expenseCount: 0, total: 0 }, ...known];
  const naming = 'name' in target;
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        {t('move.project')}
        <ProjectSelect
          projects={listed}
          value={naming ? NEW : target.slug}
          onChange={(next) => onChange(next === NEW ? { name: '' } : { slug: next })}
          className="font-normal"
        >
          <option value={NEW}>{t('move.new')}</option>
        </ProjectSelect>
      </label>
      {naming && (
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          {t('move.newName')}
          <input
            autoFocus
            value={target.name}
            maxLength={120}
            onChange={(event) => onChange({ name: event.target.value })}
            className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
          />
        </label>
      )}
      <p aria-live="polite" className="text-sm text-slate-600 empty:hidden">
        {effect}
      </p>
    </div>
  );
}
