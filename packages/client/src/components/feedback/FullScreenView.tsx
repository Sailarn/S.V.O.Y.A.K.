import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** Something to look at as large as the screen allows, over everything else — drawn at the
 *  page's root, so nothing a stage layers over its own content covers it. A tap anywhere —
 *  what it shows included — Escape, or the corner button closes it. */
export function FullScreenView({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  useEscapeKey(onClose);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 flex items-center justify-center bg-(--scrim) p-4 backdrop-blur-[6px]"
    >
      {/* The whole view closes it: what it shows lets a tap through to the backdrop. */}
      <button
        type="button"
        aria-label={t('inspector.close')}
        className="absolute inset-0 cursor-zoom-out"
        onClick={onClose}
      />
      <div className="pointer-events-none relative flex h-full w-full items-center justify-center">
        {children}
      </div>
      <IconButton
        icon="x"
        label={t('inspector.close')}
        variant="quiet"
        className="absolute top-3 right-3"
        onClick={onClose}
      />
    </div>,
    document.body,
  );
}
