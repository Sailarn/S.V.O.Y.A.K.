import type { MediaItemKind } from '@svoyak/siq/document';
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import type { IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { useCloseOnOutsidePress } from '@/lib/useCloseOnOutsidePress';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { usePack } from '@/screens/editor/packEditing';

/** The room a popup keeps from the screen's edge. */
const EDGE_GAP = 8;

/** What each kind of file may be, for the file picker. */
const ACCEPTS: Record<MediaItemKind, string> = {
  image: 'image/*',
  audio: 'audio/*',
  video: 'video/*',
  html: '.html,.htm',
};

/** «Картинка ▾»: a file from disk, or one the pack already holds (D-120). */
export function MediaMenu({
  kind,
  label,
  icon,
  onChosen,
}: {
  kind: MediaItemKind;
  label: string;
  icon: IconName;
  onChosen: (name: string) => void;
}) {
  const { t } = useTranslation();
  const { media } = usePack();
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const menuRef = useCloseOnOutsidePress<HTMLDivElement>(open, close);
  useEscapeKey(close);
  const names = open ? media.names(kind) : [];
  const popup = useRef<HTMLDivElement>(null);
  // Opened towards the side with room: the last button in a row would run off the screen.
  const [towardsLeft, setTowardsLeft] = useState(false);
  useLayoutEffect(() => {
    if (!open) return setTowardsLeft(false);
    const box = popup.current?.getBoundingClientRect();
    if (box && box.right > window.innerWidth - EDGE_GAP) setTowardsLeft(true);
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <Button size="sm" icon={icon} aria-expanded={open} onClick={() => setOpen((was) => !was)}>
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        accept={ACCEPTS[kind]}
        className="hidden"
        aria-label={label}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          close();
          void media.add(kind, file).then((name) => {
            if (name !== null) onChosen(name);
          });
        }}
      />
      {open ? (
        <div
          ref={popup}
          className={cn(
            'absolute top-full z-20 mt-1 flex max-h-72 w-72 max-w-[80vw] flex-col overflow-y-auto rounded-md border border-line bg-surface-3 p-1 shadow-2',
            towardsLeft ? 'right-0' : 'left-0',
          )}
        >
          <MenuItem onClick={() => input.current?.click()}>
            {t('editor.question.fromDisk')}
          </MenuItem>
          {names.length > 0 ? (
            <span className="shrink-0 px-3 pt-2 pb-1 font-semibold text-fg-muted text-xs">
              {t('editor.question.fromPack')}
            </span>
          ) : null}
          {names.map((name) => (
            <MenuItem
              key={name}
              title={name}
              onClick={() => {
                close();
                onChosen(name);
              }}
            >
              {name}
            </MenuItem>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function MenuItem({
  onClick,
  title,
  children,
}: {
  onClick: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    // A row keeps its height: the list scrolls rather than squeezing its rows.
    <button
      type="button"
      title={title}
      className="shrink-0 cursor-pointer truncate rounded-sm border-0 bg-transparent px-3 py-2 text-left text-fg text-sm hover:bg-white/6"
      onClick={onClick}
    >
      {children}
    </button>
  );
}
