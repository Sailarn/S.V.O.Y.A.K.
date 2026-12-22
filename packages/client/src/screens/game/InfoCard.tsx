import { type ReactNode, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** What opens the card: its words for a screen reader, its glyph, and whether it sits in a
 *  corner of the stage (a finger's size) rather than at the end of a line in the feed. */
export interface InfoTrigger {
  label: string;
  icon: IconName;
  corner?: boolean;
}

/** A small card behind an «i» (handoff: ChatPanel — a score line stays one line, where it came
 *  from sits behind an «i»; a pencil for the host, who may change it). It opens in the middle
 *  of the screen, over a dimmed table: the feed scrolls and clips, and a card never is. A tap
 *  outside it, or Escape, closes it. */
export function InfoCard({
  trigger,
  children,
}: {
  trigger: InfoTrigger;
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
        aria-label={trigger.label}
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={cn(
          'flex cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-white/8 hover:text-fg',
          trigger.corner ? 'size-9' : 'size-5',
        )}
      >
        <Icon name={trigger.icon} size={trigger.corner ? 18 : 12} />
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
