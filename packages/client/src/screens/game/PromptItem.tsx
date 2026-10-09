import type { OpenQuestion } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { Lightbox } from '@/components/feedback/Lightbox';
import { cn } from '@/lib/cn';
import { useMediaUrl } from '@/lib/media/mediaSource';
import type { Followed } from '@/lib/media/useQuestionMedia';
import { packEntryOf } from '@/net/packs';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import { QuestionMedia } from '@/screens/game/QuestionMedia';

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

/** How an image takes its place: `fill` — as big as the space left for it, never past it,
 *  so a question never scrolls (the stage's own images); `withOptions` — an `options`
 *  question's own picture, filling the room above the choices on a big screen and small on
 *  a phone, where the choices need the space; `inline` — its own size, inside a choice. A
 *  tap on any of them opens it full-size (`Lightbox`). */
export type ImageLayout = 'fill' | 'withOptions' | 'inline';

const IMAGE_LAYOUT: Record<ImageLayout, { button: string; image: string }> = {
  fill: {
    button: 'flex min-h-0 w-full flex-1 items-center justify-center',
    image: 'h-full w-full object-contain',
  },
  withOptions: {
    button: 'desk:flex desk:min-h-0 desk:w-full desk:flex-1 desk:items-center desk:justify-center',
    image:
      'max-h-28 max-w-28 rounded-md object-contain desk:h-full desk:max-h-none desk:w-full desk:max-w-none',
  },
  inline: { button: '', image: 'max-h-full max-w-full rounded-md object-contain' },
};

export function PromptItem({
  packId,
  item,
  follows,
  onControl,
  imageLayout = 'inline',
  onMediaEnded,
}: {
  packId: string;
  item: OpenQuestion['prompt'][number];
  /** The shared playback its clip follows (D-88); absent for one this device plays on its
   *  own — a question looked back at after its answer. */
  follows?: Followed;
  /** The host's controls over that playback; absent for everyone else. */
  onControl?: MediaBarMode & { kind: 'host' };
  imageLayout?: ImageLayout;
  /** This item's clip has played to its end — for the question's own clips it waits for. */
  onMediaEnded?: () => void;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const mediaUrl = useMediaUrl();
  const entry = packEntryOf(item);
  const url = entry ? mediaUrl(packId, entry) : item.value;
  const onError = () => setFailed(true);

  if (failed) return <FailedMedia />;

  switch (item.kind) {
    case 'image': {
      const layout = IMAGE_LAYOUT[imageLayout];
      return (
        <>
          <button
            type="button"
            aria-label={t('board.options.magnify')}
            onClick={() => setZoomed(true)}
            className={cn('cursor-zoom-in', layout.button)}
          >
            <img src={url} alt="" onError={onError} className={layout.image} />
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
    // Started by the app itself rather than `autoplay` (D-67): the host or the picker
    // choosing the question is what earns it, and a browser that still refuses gets a tap.
    case 'audio':
    case 'video':
      return (
        <QuestionMedia
          kind={item.kind}
          url={url}
          follows={follows}
          {...(onControl ? { onControl } : {})}
          onFailed={onError}
          {...(onMediaEnded ? { onEnded: onMediaEnded } : {})}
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
