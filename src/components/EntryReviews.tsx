import { useState, type FormEvent } from 'react';
import { useTranslation } from '../i18n';
import { formatDate } from '../lib/format';
import { MAX_NOTE, type Answer, type Review } from '../lib/reviews';
import { mainButton, plainButton } from './buttons';

interface Props {
  entryId: string;
  reviews: Review[];
  /** Whether the person says if it is right. An owner only reads the answers. */
  asked: boolean;
  onAnswer: (answer: Answer) => Promise<void>;
}

/** What people said about an entry, and the buttons to say it. */
export function EntryReviews({ entryId, reviews, asked, onAnswer }: Props) {
  const { t } = useTranslation();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const mine = reviews.find((r) => r.mine);
  const answer = async (what: Omit<Answer, 'entryId'>) => {
    setBusy(true);
    setFailed(false);
    try {
      await onAnswer({ entryId, ...what });
      setNote(null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const ask = (event: FormEvent) => {
    event.preventDefault();
    if (note?.trim()) void answer({ state: 'question', note: note.trim() });
  };
  if (!asked && !reviews.length) return null;
  return (
    <section aria-label={t('review.title')} className="flex flex-col gap-3 border-t border-slate-200 pt-4 text-sm">
      {reviews.map((review) => {
        const name = review.by.name ?? t('people.someone');
        const open = review.state === 'question';
        return (
          <div key={review.by.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2 ${open ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-700'}`}>
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-medium">
                {review.state === 'right'
                  ? review.mine ? t('review.youRight') : t('review.right', { name })
                  : review.mine ? t(open ? 'review.youAsked' : 'review.yoursSettled') : t(open ? 'review.asks' : 'review.settled', { name })}
              </p>
              {review.state !== 'right' && <p className="break-words">{review.note}</p>}
              <p className="text-slate-600">{formatDate(review.at.slice(0, 10))}</p>
            </div>
            {open && <button type="button" disabled={busy} onClick={() => void answer({ state: 'settled', by: review.by.id })} className={plainButton}>{t('review.settle')}</button>}
          </div>
        );
      })}
      {asked && note === null && (
        <>
          <div>
            <p className="font-medium text-slate-900">{t('review.ask')}</p>
            <p className="text-slate-500">{t('review.whoSees')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => setNote('')} className={plainButton}>{t('review.question')}</button>
            {mine?.state !== 'right' && <button type="button" disabled={busy} onClick={() => void answer({ state: 'right' })} className={mainButton}>{t('review.isRight')}</button>}
          </div>
        </>
      )}
      {note !== null && (
        <form onSubmit={ask} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 font-medium text-slate-700">
            {t('review.what')}
            <textarea autoFocus rows={3} maxLength={MAX_NOTE} value={note} onChange={(event) => setNote(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => setNote(null)} className={plainButton}>{t('edit.cancel')}</button>
            <button type="submit" disabled={busy || !note.trim()} className={mainButton}>{t('review.send')}</button>
          </div>
        </form>
      )}
      {failed && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">{t('people.failed')}</p>}
    </section>
  );
}
