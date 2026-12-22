import { type ReactNode, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** The «i» behind a score line in the feed (handoff: ChatPanel — a score line stays one line,
 *  where it came from sits behind an «i»; a pencil for the host, who may change it). It opens
 *  as a small card in the middle of the screen, over a dimmed table: the feed scrolls and
 *  clips, and a card never is. A tap outside it, or Escape, closes it. */
export function FeedInfoCard({
  editable,
  children,
}: {
  editable: boolean;
  /** The card's content, given the way to close it once a change is made. */
  children: (close: () => void) => ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEscapeKey(close);

  return (
    <>
      <button
        type="button"
        aria-label={t('feed.info.open')}
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex size-5 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-white/8 hover:text-fg"
      >
        <Icon name={editable ? 'pencil' : 'info'} size={12} />
      </button>
      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <button
                type="button"
                aria-label={t('inspector.close')}
                className="absolute inset-0 cursor-default bg-(--scrim)"
                onClick={close}
              />
              <div
                role="dialog"
                className="relative flex w-full max-w-72 flex-col gap-1 rounded-md border border-line bg-surface-2 p-3 text-fg-secondary text-sm shadow-2"
              >
                {children(close)}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
