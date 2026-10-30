import { type MediaItemKind, mediaPath } from '@svoyak/siq/document';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lightbox } from '@/components/feedback/Lightbox';
import { usePack } from '@/screens/editor/packEditing';

// Its menu lives in its own file; importers of this module reach it here too.
export { MediaMenu } from '@/screens/editor/MediaMenu';

/** A pack file as a page address while it is shown; null while loading or when missing. */
export function usePackFileUrl(path: string): { url: string | null; missing: boolean } {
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
