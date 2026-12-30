import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { SpotControls } from '@/screens/editor/SpotControls';
import type { SpotEditing } from '@/screens/editor/useSpotEditing';
import { PointPicture } from '@/screens/game/PointPicture';

/** A point question's picture as large as the screen allows, to put the right spot exactly
 *  where it belongs: clicked, or aimed with the magnifier while the button is held. */
export function SpotWindow({
  url,
  editing,
  onClose,
}: {
  url: string;
  editing: SpotEditing;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  useEscapeKey(onClose);
  const { ring, place } = editing;
  const title = t('editor.question.spot');
  return createPortal(
    <div className="fixed inset-0 z-50 flex p-4">
      <button
        type="button"
        aria-label={t('inspector.close')}
        className="absolute inset-0 cursor-default bg-(--scrim)"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex min-h-0 w-full flex-col gap-3 rounded-lg border border-line bg-surface-1 p-4 shadow-3"
      >
        <header className="flex shrink-0 items-center gap-3">
          <h2 className="font-bold font-display text-lg tracking-display">{title}</h2>
          <p className="min-w-0 flex-1 text-fg-muted text-sm">{t('editor.question.spotAim')}</p>
          <IconButton
            icon="x"
            label={t('inspector.close')}
            variant="quiet"
            size="sm"
            onClick={onClose}
          />
        </header>
        <PointPicture
          url={url}
          markers={[{ x: ring.x, y: ring.y, tone: 'right' }]}
          ring={ring}
          onTap={place}
          tapLabel={title}
        />
        <SpotControls editing={editing} />
      </div>
    </div>,
    document.body,
  );
}
