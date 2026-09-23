import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** A panel over the game (handoff: `HostTools.jsx`'s `Sheet`): from the right edge on a
 *  desk, full height over everything on a phone — a tool used one-handed under pressure.
 *  The backdrop, the corner button and Escape all close it. */
export function Sheet({
  title,
  note,
  onClose,
  onBack,
  children,
}: {
  title: string;
  /** One line under the title, when the sheet needs to say what it is for. */
  note?: string;
  onClose: () => void;
  /** A second-level view of the same sheet goes back to the first one with this. */
  onBack?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  useEscapeKey(onClose);

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-40">
      <button
        type="button"
        aria-label={t('inspector.close')}
        className="absolute inset-0 bg-(--scrim)"
        onClick={onClose}
      />
      <div className="absolute flex flex-col gap-3 border border-line-strong bg-surface-1 p-4 shadow-2 desk:top-0 desk:right-0 desk:bottom-0 desk:w-95 desk:rounded-l-lg desk:border-r-0 phone:inset-0">
        <div className="flex items-center gap-2">
          {onBack ? (
            <IconButton
              icon="arrow-left"
              label={t('tools.back')}
              variant="quiet"
              onClick={onBack}
            />
          ) : null}
          <span className="flex-1 font-bold font-display text-lg tracking-display">{title}</span>
          <IconButton icon="x" label={t('inspector.close')} variant="quiet" onClick={onClose} />
        </div>
        {note ? <span className="text-fg-muted text-sm">{note}</span> : null}
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5">{children}</div>
      </div>
    </div>
  );
}
