import type { ReactNode } from 'react';
import { changeable } from '../lib/people';
import { fullName, grouped } from '../lib/subcontracts';
import type { Project } from '../lib/types';
import { useTranslation } from '../i18n';

interface Props {
  projects: Project[];
  value: string | null;
  onChange: (slug: string) => void;
  /** Needed when no visible label is attached. */
  label?: string;
  className?: string;
  /** More options, after the projects. */
  children?: ReactNode;
}

export function ProjectSelect({ projects, value, onChange, label, className = '', children }: Props) {
  const { t } = useTranslation();
  const tone = value
    ? 'border-slate-300 bg-white text-slate-900'
    : 'border-amber-500 bg-amber-50 text-amber-800';
  return (
    <select
      value={value ?? ''}
      aria-label={label}
      onChange={(event) => event.target.value && onChange(event.target.value)}
      className={`h-11 w-full rounded-lg border px-3 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 ${tone} ${className}`}
    >
      {!value && <option value="">{t('inbox.pickProject')}</option>}
      {changeable(grouped(projects).flatMap(({ project, parts }) => [project, ...parts])).map((project) => (
        <option key={project.slug} value={project.slug}>
          {fullName(project, projects)}
        </option>
      ))}
      {children}
    </select>
  );
}
