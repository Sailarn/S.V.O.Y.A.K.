import type { ContentItem } from '@svoyak/siq';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { fileLabel } from '@/lib/fileLabel';
import { mediaUrl } from '@/net/packs';
import { Lightbox } from '@/screens/inspector/Lightbox';

/** Where a media item's file lives inside the pack. The folder comes from the item's
 *  type, exactly as the reader resolves it. */
const FOLDERS = { image: 'Images', audio: 'Audio', video: 'Video', html: 'Texts' } as const;

function entryOf(item: ContentItem): string | null {
  if (item.source !== 'pack' || item.kind === 'text') return null;
  return `${FOLDERS[item.kind]}/${item.value}`;
}

/** One piece of a question, shown the way the host will see it in play: text read out,
 *  a picture, a clip that plays. A link the pack still carries is shown as a link,
 *  because that is exactly what it will be during the game. */
export function MediaView({ packId, item }: { packId: string; item: ContentItem }) {
  const { t } = useTranslation();

  if (item.kind === 'text') {
    return (
      <p className="text-base wrap-anywhere text-fg">
        {item.placement === 'replic' ? (
          <span className="mr-2 text-fg-muted">{t('inspector.hostReads')}</span>
        ) : null}
        {item.value}
      </p>
    );
  }

  if (item.source === 'url') {
    return (
      <p className="flex items-center gap-2 text-sm wrap-anywhere text-amber-300">
        <Icon name="wifi-off" size={16} />
        {t('inspector.stillALink', { url: item.value })}
      </p>
    );
  }

  const entry = entryOf(item);
  if (entry === null) return null;
  const source = mediaUrl(packId, entry);

  if (item.kind === 'image') {
    return <Picture source={source} alt={fileLabel(item.value)} />;
  }

  if (item.kind === 'audio') {
    return (
      <div className="flex w-full flex-col items-center gap-1">
        {/** biome-ignore lint/a11y/useMediaCaption: a pack's audio has no caption track. */}
        <audio src={source} controls className="w-full max-w-80" />
        <span className="text-xs text-fg-muted">
          {fileLabel(item.value)}
          {item.placement === 'background' ? ` · ${t('inspector.background')}` : ''}
        </span>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-1">
      {/* Wide enough that the play button and the scrubber are actually usable. */}
      {/** biome-ignore lint/a11y/useMediaCaption: a pack's video has no caption track. */}
      <video
        src={source}
        controls
        preload="metadata"
        className="max-h-64 w-full max-w-100 min-w-72 rounded-md"
      />
      <span className="text-xs text-fg-muted">{fileLabel(item.value)}</span>
    </div>
  );
}

/** A thumbnail, so several questions can be open at once, and full size on a click. It
 *  is never blown up past its own size. */
function Picture({ source, alt }: { source: string; alt: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex w-full justify-center">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="max-w-full cursor-zoom-in rounded-md border border-line-subtle p-0"
      >
        <img src={source} alt={alt} className="block max-h-40 max-w-full rounded-md" />
      </button>
      {open ? <Lightbox source={source} alt={alt} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
