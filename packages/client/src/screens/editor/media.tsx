import { type MediaItemKind, mediaPath } from '@svoyak/siq/document';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import type { IconName } from '@/components/core/Icon';
import { Lightbox } from '@/components/feedback/Lightbox';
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

/** A pack file as a page address while it is shown; null while loading or when missing. */
function usePackFileUrl(path: string): { url: string | null; missing: boolean } {
  const { media } = usePack();
  const [state, setState] = useState<{ url: string | null; missing: boolean }>({
    url: null,
    missing: false,
  });
  useEffect(() => {
    let url: string | null = null;
    let current = true;
    void media.file(path).then((file) => {
      if (!current) return;
      url = file ? URL.createObjectURL(file) : null;
      setState({ url, missing: file === null });
    });
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [media, path]);
  return state;
}

/** A picture, sound or video at `url`, small enough to sit in the editor. A picture keeps
 *  its own shape; `zoomable` opens it at full size on a click. */
function MediaElement({
  kind,
  url,
  name,
  zoomable = false,
}: {
  kind: MediaItemKind;
  url: string;
  name: string;
  zoomable?: boolean;
}) {
  const { t } = useTranslation();
  const [zoomed, setZoomed] = useState(false);
  // A pack's own sound or clip, played to its author: there are no captions to give.
  if (kind === 'audio') {
    // biome-ignore lint/a11y/useMediaCaption: a pack's own sound, played to its author
    return <audio controls src={url} className="w-full" title={name} />;
  }
  if (kind === 'video') {
    // biome-ignore lint/a11y/useMediaCaption: a pack's own clip, shown to its author
    return <video controls src={url} className="max-h-48 self-start rounded-sm" title={name} />;
  }
  if (kind === 'html') return <p className="text-fg-secondary text-sm">{name}</p>;
  const picture = (
    <img src={url} alt={name} className="block h-auto max-h-72 w-auto max-w-full rounded-sm" />
  );
  if (!zoomable) return <span className="self-start">{picture}</span>;
  return (
    <>
      <button
        type="button"
        aria-label={t('editor.question.zoom', { name })}
        className="w-fit cursor-zoom-in self-start border-0 bg-transparent p-0"
        onClick={() => setZoomed(true)}
      >
        {picture}
      </button>
      {zoomed ? <Lightbox source={url} alt={name} onClose={() => setZoomed(false)} /> : null}
    </>
  );
}

/** A picture, sound or video of the pack, small enough to sit in the editor. `children`
 *  draws over a picture (the point picker's marks). */
export function MediaPreview({
  kind,
  name,
  zoomable = false,
  onPictureClick,
  children,
}: {
  kind: MediaItemKind;
  name: string;
  zoomable?: boolean;
  onPictureClick?: (x: number, y: number) => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { url, missing } = usePackFileUrl(mediaPath(kind, name));
  if (missing) {
    return <p className="text-amber-300 text-sm">{t('editor.question.missingFile', { name })}</p>;
  }
  if (!url) return <p className="text-fg-muted text-sm">{name}</p>;
  if (kind !== 'image' || !onPictureClick) {
    return <MediaElement kind={kind} url={url} name={name} zoomable={zoomable} />;
  }
  return (
    <button
      type="button"
      className="relative inline-block w-fit cursor-crosshair border-0 bg-transparent p-0"
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        onPictureClick(
          (event.clientX - box.left) / box.width,
          (event.clientY - box.top) / box.height,
        );
      }}
    >
      <img src={url} alt={name} className="block max-h-56 rounded-sm" />
      {children}
    </button>
  );
}

/** A picture, sound or video the pack links to on the internet, played from there: what the
 *  game would show, if the link still works (D-126). */
export function LinkedMedia({ kind, url }: { kind: MediaItemKind; url: string }) {
  return <MediaElement kind={kind} url={url} name={url} zoomable />;
}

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
