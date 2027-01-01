import type { InboxItem } from '../../src/lib/inboxItem';
import type { Expense, ProjectData } from '../../src/lib/types';
import { isBill, remainingOnBill, toBRL } from '../../src/lib/bills';
import { amountOf, longDay, money, plain } from './words';

export interface Found {
  projects: ProjectData[];
  contracts: ProjectData[];
  entries: { project: ProjectData; entry: Expense }[];
  inbox: InboxItem[];
  /** What the payments found add up to. */
  paid: number;
}

const onlyAmount = (text: string) => /^(r\$|us\$)?\s*[\d.,]+$/.test(text);

/** 1240 and 1.240 and 1.240,00 all find an entry of 1240. */
function sameAmount(amount: number | null, asked: string): boolean {
  if (amount === null) return false;
  const typed = asked.replace(/[^\d.,]/g, '');
  const cents = /[.,](\d{2})$/.exec(typed);
  const digits = typed.replace(/[.,]/g, '');
  if (!digits) return false;
  const all = String(Math.round(Math.abs(amount) * 100));
  return cents ? all === digits : all.slice(0, -2) === digits;
}

function has(words: (string | undefined)[], amount: number | null, asked: string): boolean {
  if (onlyAmount(asked) && sameAmount(amount, asked)) return true;
  const all = plain(words.filter(Boolean).join(' | '));
  return asked.split(/\s+/).every((word) => all.includes(word)) || all.includes(asked);
}

export function find(text: string, projects: ProjectData[], inbox: InboxItem[]): Found {
  const asked = plain(text);
  if (!asked) return { projects: [], contracts: [], entries: [], inbox: [], paid: 0 };
  const names = new Map(projects.map((project) => [project.slug, project.name]));
  const entries = projects
    .flatMap((project) => project.expenses.map((entry) => ({ project, entry })))
    .filter(({ project, entry }) => {
      const unpaid = isBill(entry) && remainingOnBill(entry, project.expenses) > 0;
      return has(
        [entry.payee, entry.payer, entry.description, entry.category, project.name, longDay(entry.date), entry.date, amountOf(entry), unpaid ? 'not paid' : ''],
        entry.amount,
        asked,
      );
    })
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
  return {
    projects: projects.filter((project) => plain(project.name).includes(asked)),
    contracts: projects.filter(
      (project) => project.plannedLabor && has([project.name, 'contract', money(project.plannedLabor)], project.plannedLabor, asked),
    ),
    entries,
    inbox: inbox.filter((item) => {
      const f = item.fields;
      return has(
        [f.payee, f.payer, f.description, f.category, names.get(item.projectSlug ?? ''), f.date && longDay(f.date), f.date, item.transactionId ?? ''],
        f.amount,
        asked,
      );
    }),
    paid: entries.filter(({ entry }) => !isBill(entry)).reduce((sum, { entry }) => sum + toBRL(entry), 0),
  };
}
