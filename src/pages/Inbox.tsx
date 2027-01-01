import { useState, type ReactNode } from 'react';
import { Banner } from '../components/Banner';
import { InboxDropZone } from '../components/InboxDropZone';
import { InboxRow, ReadingRow } from '../components/InboxRow';
import { isChecking, isReady, openable, totalInBRL, useInbox, type InboxItem } from '../lib/inbox';
import { formatMoney } from '../lib/format';
import { useProjects } from '../lib/projects';
import { useTranslation } from '../i18n';

export function Inbox() {
  const { t } = useTranslation();
  const inbox = useInbox();
  const { projects } = useProjects();
  const [saving, setSaving] = useState(false);

  const sending = inbox.uploads.filter((upload) => !upload.error);
  const notSent = inbox.uploads.filter((upload) => upload.error);
  const reading = inbox.items.filter((item) => item.status === 'reading' || isChecking(item));
  const ready = inbox.items.filter(isReady);
  const needsLook = openable(inbox.items).filter((item) => !isReady(item) && !isChecking(item));
  const nothing = inbox.items.length === 0 && inbox.uploads.length === 0;

  const saveReady = async () => {
    setSaving(true);
    await inbox.save(
      ready.flatMap(({ id, projectSlug }) => (projectSlug ? [{ id, projectSlug }] : [])),
    );
    setSaving(false);
  };

  const row = (item: InboxItem) => (
    <InboxRow
      key={item.id}
      item={item}
      projects={projects ?? []}
      onProject={(projectSlug) => void inbox.edit(item.id, { projectSlug })}
    />
  );

  const total = totalInBRL(ready);
  const one = ready.length === 1;
  const saveLabel =
    total === null
      ? t(one ? 'inbox.saveReadyOne' : 'inbox.saveReadyMany', { count: ready.length })
      : t(one ? 'inbox.saveReadyOneTotal' : 'inbox.saveReadyManyTotal', {
          count: ready.length,
          total: formatMoney(total),
        });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-28 sm:px-6 sm:py-10 sm:pb-28">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
        {t('inbox.title')}
      </h1>
      <p className="mt-1 text-slate-500">{t('inbox.subtitle')}</p>

      {!inbox.available ? (
        <div className="mt-6">
          <Banner variant={inbox.loading ? 'muted' : 'error'}>
            {t(
              inbox.loading
                ? 'inbox.loading'
                : inbox.offline
                  ? 'inbox.offline'
                  : 'inbox.unavailable',
            )}
          </Banner>
        </div>
      ) : (
        <>
          <div className="mt-6">
            <InboxDropZone onFiles={inbox.add} />
          </div>

          {inbox.offline && (
            <div className="mt-4">
              <Banner variant="error">{t('inbox.offline')}</Banner>
            </div>
          )}

          {notSent.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2" role="alert">
              {notSent.map((upload) => (
                <li
                  key={upload.key}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800"
                >
                  <span className="min-w-0 flex-1 basis-52 break-words">
                    {t(`upload.${upload.error ?? 'failed'}`, { name: upload.name })}
                  </span>
                  {(upload.error === 'failed' || upload.error === 'full') && (
                    <button
                      type="button"
                      onClick={() => inbox.retryUpload(upload.key)}
                      className="h-9 font-medium underline underline-offset-2"
                    >
                      {t('upload.retry')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => inbox.dismissUpload(upload.key)}
                    className="h-9 font-medium underline underline-offset-2"
                  >
                    {t('upload.dismiss')}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {sending.length + reading.length > 0 && (
            <Group title={t('inbox.reading')} count={sending.length + reading.length}>
              {reading.map((item) => (
                <ReadingRow key={item.id} name={item.fields.payee || item.originalName} />
              ))}
              {sending.map((upload) => (
                <ReadingRow key={upload.key} name={upload.name} />
              ))}
            </Group>
          )}

          {needsLook.length > 0 && (
            <Group title={t('inbox.needsLook')} count={needsLook.length}>
              {needsLook.map(row)}
            </Group>
          )}

          {ready.length > 0 && (
            <Group
              title={t('inbox.ready')}
              count={ready.length}
              action={
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveReady()}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-500"
                >
                  {saving ? t('inbox.saving') : saveLabel}
                </button>
              }
            >
              {ready.map(row)}
            </Group>
          )}

          {nothing && (
            <div className="mt-8 rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
              <h2 className="text-lg font-semibold text-slate-900">{t('inbox.emptyTitle')}</h2>
              <p className="mt-1 text-slate-600">{t('inbox.emptyBody')}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface GroupProps {
  title: string;
  count: number;
  action?: ReactNode;
  children: ReactNode;
}

function Group({ title, count, action, children }: GroupProps) {
  return (
    <section className="mt-8" aria-label={title}>
      <header className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">
          {title} <span className="ml-1 font-normal tabular-nums text-slate-500">{count}</span>
        </h2>
        {action}
      </header>
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {children}
      </ul>
    </section>
  );
}
