import { useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from '../i18n';

// Without HEIC in the list, an iPhone converts its photos to JPEG.
const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

interface Props {
  onFiles: (files: File[]) => void;
}

export function InboxDropZone({ onFiles }: Props) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    // Lets the same files be chosen again.
    event.target.value = '';
    if (files.length) onFiles(files);
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const files = [...event.dataTransfer.files];
        if (files.length) onFiles(files);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT}
        onChange={pick}
        hidden
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`flex w-full items-center gap-4 rounded-xl border-2 border-dashed px-5 py-4 text-left transition hover:border-brand-500 hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
          dragging ? 'border-brand-500 bg-brand-50' : 'border-slate-300'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-7 w-7 shrink-0 text-slate-500"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 3h7l4 4v14H7z" />
          <path d="M12.5 17v-6m-2.5 2.4 2.5-2.4 2.5 2.4" />
        </svg>
        <span>
          <span className="block font-semibold text-slate-900">{t('inbox.drop')}</span>
          <span className="block text-sm text-slate-600">{t('inbox.dropHint')}</span>
        </span>
      </button>
    </div>
  );
}
