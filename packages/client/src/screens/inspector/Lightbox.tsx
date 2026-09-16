import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';

/** A picture at the size it really is, over everything else. Escape, a click outside, or
 *  the corner button closes it. */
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

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="fixed inset-0 z-50 flex items-center justify-center bg-(--scrim) p-4 backdrop-blur-[6px]"
    >
      {/* The backdrop closes the view; the picture on top of it does not. */}
      <button
        type="button"
        aria-label={t('inspector.close')}
        className="absolute inset-0 cursor-zoom-out"
        onClick={onClose}
      />
      <img src={source} alt={alt} className="relative max-h-full max-w-full object-contain" />
      <IconButton
        icon="x"
        label={t('inspector.close')}
        variant="quiet"
        className="absolute top-3 right-3"
        onClick={onClose}
      />
    </div>
  );
}
