import type { OpenQuestion } from '@svoyak/protocol';
import { type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { useQuestionMedia } from '@/lib/useQuestionMedia';
import { mediaUrl, packEntryOf } from '@/net/packs';
import { Lightbox } from '@/screens/inspector/Lightbox';
import { useMediaSound } from '@/state/mediaSound';
import { useRoom } from '@/state/room';

const VIDEO_CLASS = 'max-h-full max-w-full rounded-md';

/** A file that will not load says so, in place of a broken image icon or a silent, empty
 *  player — the question keeps going either way, it just says what happened. */
function FailedMedia() {
  const { t } = useTranslation();
  return (
    <p className="flex items-center gap-2 text-amber-300 text-sm">
      <Icon name="wifi-off" size={16} />
      {t('board.mediaFailed')}
    </p>
  );
}

/** Seeks a freshly loaded clip to where it ought to be by now, so a viewer whose connection
 *  loaded it a beat late still lands close to the same frame everyone else is watching,
 *  rather than starting over from zero. `syncAt` is the one moment every viewer shares —
 *  when the question itself opened — so this only ever runs once, right as playback would
 *  otherwise begin at the start. */
function syncToNow(element: HTMLMediaElement, syncAt: number): void {
  const elapsed = (Date.now() - syncAt) / 1000;
  if (elapsed > 0 && Number.isFinite(element.duration) && elapsed < element.duration) {
    element.currentTime = elapsed;
  }
}

export function PromptItem({
  packId,
  item,
  syncAt,
  compact,
  magnifiable = true,
}: {
  packId: string;
  item: OpenQuestion['prompt'][number];
  /** When this question opened, for video/audio to catch up to — omitted for the revealed
   *  answer's own media, which has no shared "everyone is watching this live" moment. */
  syncAt?: number;
  /** An `options` question shares the stage with the choices themselves, so its own image
   *  sits small, next to them, rather than filling the space the way one with nothing else
   *  to show does — a tap still opens it full-size (`Lightbox`), so shrinking it costs
   *  nothing. */
  compact?: boolean;
  /** An option's own content sits inside that option's own button already — a second,
   *  nested button to magnify it would be invalid markup, so an image there is plain,
   *  the one place this is ever turned off. */
  magnifiable?: boolean;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  // Every clip plays at this device's own media sound (D-57, D-65) — muted when the room
  // keeps sound on watchers' screens only, until the person turns it on on the player
  // itself — and stops while the host has the game paused.
  const paused = useRoom((state) => state.room?.game?.pausedSince != null);
  const { sound, choose } = useMediaSound();
  const mediaRef = useQuestionMedia({ sound, paused, onChoose: choose });
  const entry = packEntryOf(item);
  const url = entry ? mediaUrl(packId, entry) : item.value;
  const onError = () => setFailed(true);
  const onLoadedMetadata = (event: SyntheticEvent<HTMLMediaElement>) => {
    if (syncAt !== undefined) syncToNow(event.currentTarget, syncAt);
  };

  if (failed) return <FailedMedia />;

  switch (item.kind) {
    case 'image': {
      const sizeClass = cn(
        'max-h-full max-w-full rounded-md object-contain',
        compact && 'max-h-28 max-w-28 desk:max-h-40 desk:max-w-40',
      );
      if (!magnifiable) return <img src={url} alt="" onError={onError} className={sizeClass} />;
      return (
        <>
          <button
            type="button"
            aria-label={t('board.options.magnify')}
            onClick={() => setZoomed(true)}
            className="cursor-zoom-in"
          >
            <img src={url} alt="" onError={onError} className={sizeClass} />
          </button>
          {zoomed ? (
            <Lightbox
              source={url}
              alt={t('board.options.magnify')}
              onClose={() => setZoomed(false)}
            />
          ) : null}
        </>
      );
    }
    // The `.siq` format carries no caption track for either kind — there is nothing to
    // point a <track> at yet. Both start themselves: the host or the picker choosing the
    // question is the user gesture that earns it, the same as pressing play by hand would.
    case 'audio':
      return (
        // biome-ignore lint/a11y/useMediaCaption: see above.
        <audio
          ref={mediaRef}
          controls
          autoPlay
          src={url}
          onError={onError}
          onLoadedMetadata={onLoadedMetadata}
          className="w-full max-w-sm"
        />
      );
    case 'video':
      return (
        // biome-ignore lint/a11y/useMediaCaption: see above.
        <video
          ref={mediaRef}
          controls
          autoPlay
          src={url}
          onError={onError}
          onLoadedMetadata={onLoadedMetadata}
          className={VIDEO_CLASS}
        />
      );
    // `html` is pack markup nobody's real pack uses yet; shown as plain text rather than
    // trusting a stranger's pack with `dangerouslySetInnerHTML` (D-43).
    default:
      return (
        <p className="max-w-[34ch] text-balance font-ui font-semibold text-fg desk:text-xl phone:text-md">
          {item.value}
        </p>
      );
  }
}
