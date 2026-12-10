import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { fileLabel } from '@/lib/fileLabel';
import { PACK_FILE_EXTENSIONS } from '@/lib/packExtensions';
import { useLayout } from '@/lib/useLayout';
import { packRoute, ROUTES } from '@/routes';
import { megabytes, PackOverview, Warnings } from '@/screens/parts/PackContents';
import { useNavigation } from '@/state/navigation';
import { useNewGame } from '@/state/newGame';

/** What the pack picker takes: SIGame's packs, and ours that carry modules (D-153). */
const PACK_ACCEPT = PACK_FILE_EXTENSIONS.join(', ');

/** Choosing a pack: pick the file, watch it go up, then read what it holds and what is
 *  wrong with it. Nothing here refuses a pack — the host decides. */
export function PackPanel() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const rememberOpener = useNavigation((state) => state.rememberOpener);
  const phone = useLayout() === 'phone';
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const status = useNewGame((state) => state.packStatus);
  const progress = useNewGame((state) => state.packProgress);
  const pack = useNewGame((state) => state.pack);
  const error = useNewGame((state) => state.packError);
  const choosePack = useNewGame((state) => state.choosePack);
  const clearPack = useNewGame((state) => state.clearPack);

  const pick = (file: File | undefined) => {
    if (file) void choosePack(file);
  };

  const hidden = (
    <input
      ref={fileInput}
      type="file"
      accept={PACK_ACCEPT}
      hidden
      onChange={(event) => {
        pick(event.target.files?.[0]);
        event.target.value = '';
      }}
    />
  );

  if (status === 'uploading' || status === 'reading') {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-line-subtle bg-surface-1 p-4 shadow-[var(--inner-top)]">
        <span className="font-display text-md font-bold tracking-display">
          {status === 'uploading' ? t('newGame.uploading') : t('newGame.reading')}
        </span>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/16">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-(--dur-fast) ease-out"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
        <span className="text-sm text-fg-muted">
          {status === 'uploading' ? `${Math.round(progress * 100)}%` : t('newGame.readingHint')}
        </span>
        {hidden}
      </div>
    );
  }

  if (status === 'ready' && pack) {
    return (
      <div className="flex flex-col gap-4 rounded-lg border border-line-subtle bg-surface-1 p-4 shadow-[var(--inner-top)]">
        <PackOverview summary={pack.summary} />
        {/* A pack the server already had is worth saying out loud: the host has not
            uploaded the wrong file, and nothing was downloaded a second time (D-47). */}
        {pack.knownAs ? (
          <p className="flex items-center gap-2 text-sm text-fg-muted">
            <Icon name="check" size={16} />
            {t(pack.knownAs.how === 'file' ? 'newGame.knownFile' : 'newGame.knownQuestions', {
              name: fileLabel(pack.knownAs.fileName, 28),
            })}
          </p>
        ) : null}
        <Warnings report={pack.report} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 truncate text-sm text-fg-muted">
            {fileLabel(pack.fileName, 32)} ·{' '}
            {t('newGame.fileSize', { size: megabytes(pack.bytes) })}
          </span>
          <span className="min-w-0 flex-1" />
          <Button
            icon="keyboard"
            size={phone ? 'md' : 'sm'}
            onClick={() => {
              rememberOpener(ROUTES.pack, ROUTES.newGame);
              void navigate(packRoute(pack.packId));
            }}
          >
            {t('inspector.open')}
          </Button>
          <Button variant="ghost" icon="x" size={phone ? 'md' : 'sm'} onClick={clearPack}>
            {t('newGame.remove')}
          </Button>
          <Button
            variant="secondary"
            icon="image"
            size={phone ? 'md' : 'sm'}
            onClick={() => fileInput.current?.click()}
          >
            {t('newGame.another')}
          </Button>
        </div>
        {hidden}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => fileInput.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          pick(event.dataTransfer.files[0]);
        }}
        className={`flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-6 text-center transition-colors duration-(--dur-fast) ease-out phone:min-h-33 desk:min-h-50 ${
          dragging
            ? 'border-accent bg-[#FFC53D0F]'
            : 'border-line bg-surface-1/40 hover:border-line-strong'
        }`}
      >
        <Icon name="keyboard" size={30} />
        <span className="max-w-[32ch] text-sm whitespace-pre-line text-fg-muted">
          {t('newGame.dropHint')}
        </span>
        <span className="sv-label">{PACK_ACCEPT}</span>
      </button>
      {status === 'failed' ? (
        <p className="text-sm text-red-300">{error || t('newGame.uploadFailed')}</p>
      ) : null}
      {status === 'busy' ? <p className="text-sm text-red-300">{t('newGame.packBusy')}</p> : null}
      {hidden}
    </div>
  );
}
