import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { useCloseOnOutsidePress } from '@/lib/useCloseOnOutsidePress';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** What a setting does, behind an «i» next to its name: a tap shows it, a tap anywhere else
 *  or Escape hides it — the form reads as a list of names, and the explanation is there for
 *  whoever wants it. */
export function InfoHint({ text }: { text: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const containerRef = useCloseOnOutsidePress<HTMLSpanElement>(open, close);
  useEscapeKey(close);

  return (
    <span ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={t('forms.about')}
        aria-expanded={open}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className="flex size-6 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-white/8 hover:text-fg phone:size-8"
      >
        <Icon name="info" size={14} />
      </button>
      {open ? (
        <span
          role="tooltip"
          className="absolute top-full left-0 z-20 mt-1 w-64 max-w-[80vw] rounded-md border border-line bg-surface-3 p-2 font-normal text-fg-secondary text-sm shadow-2"
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}
