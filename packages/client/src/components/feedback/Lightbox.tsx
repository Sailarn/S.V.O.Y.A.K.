import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** A picture at the size it really is, over everything else — drawn at the page's root, so
 *  nothing a stage layers over its own content covers it. A tap anywhere — the picture
 *  included — Escape, or the corner button closes it. */
export function Lightbox({
  source,
  alt,
  onClose,
}: {
  source: string;
  alt: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  useEscapeKey(onClose);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="fixed inset-0 z-50 flex items-center justify-center bg-(--scrim) p-4 backdrop-blur-[6px]"
    >
      {/* The whole view closes it: the picture lets a tap through to the backdrop. */}
      <button
        type="button"
        aria-label={t('inspector.close')}
        className="absolute inset-0 cursor-zoom-out"
        onClick={onClose}
      />
      <img
        src={source}
        alt={alt}
        className="pointer-events-none relative max-h-full max-w-full object-contain"
      />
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
