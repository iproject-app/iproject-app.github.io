import { useEffect } from 'react';
import { useInbox } from '../lib/inbox';
import { useTranslation } from '../i18n';

const VISIBLE_MS = 8000;

/** What the last save or discard did, with a way to take it back. */
export function InboxNotice() {
  const { t } = useTranslation();
  const { notice, undo, dismissNotice } = useInbox();

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(dismissNotice, VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [notice, dismissNotice]);

  let text = '';
  if (notice?.kind === 'saved') {
    text = t(notice.count === 1 ? 'notice.savedOne' : 'notice.savedMany', {
      count: notice.count,
    });
    if (notice.unsaved) text += `. ${t('notice.someLeft', { count: notice.unsaved })}`;
  } else if (notice) {
    text = t(`notice.${notice.kind}`);
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4 lg:bottom-8"
    >
      {notice && (
        <div className="pointer-events-auto flex items-center gap-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg">
          <span>{text}</span>
          {'undo' in notice && (
            <button
              type="button"
              onClick={() => void undo()}
              className="font-semibold text-brand-300 underline-offset-2 hover:underline"
            >
              {t('notice.undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
