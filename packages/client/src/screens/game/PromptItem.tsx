import type { OpenQuestion } from '@svoyak/protocol';
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { CopyableText } from '@/components/feedback/CopyableText';
import { Lightbox } from '@/components/feedback/Lightbox';
import { cn } from '@/lib/cn';
import { useMediaUrl } from '@/lib/media/mediaSource';
import type { Followed } from '@/lib/media/useQuestionMedia';
import { useSlowToLoad } from '@/lib/media/useSlowToLoad';
import { packEntryOf } from '@/net/packs';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import { QuestionMedia } from '@/screens/game/QuestionMedia';
import { ReadingProgress } from '@/screens/game/useReadingProgress';
import { ReadText } from '@/screens/parts/ReadText';

/** A file that will not load says so, in place of a broken image icon or a silent, empty
 *  player — or one still loading after ten seconds, beside it — and offers to open it on
 *  its own in a new tab, to be seen or saved there. Only on the device it happens on. */
function MediaTrouble({ url, failed }: { url: string; failed: boolean }) {
  const { t } = useTranslation();
  return (
    <p className="flex flex-wrap items-center justify-center gap-2 text-amber-300 text-sm">
      <Icon name="wifi-off" size={16} />
      {failed ? t('board.mediaFailed') : t('board.mediaSlow')}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-fg underline underline-offset-2"
      >
        {t('board.mediaOpen')}
      </a>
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
  const [ready, setReady] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const mediaUrl = useMediaUrl();
  const read = useContext(ReadingProgress)?.get(item);
  const entry = packEntryOf(item);
  const url = entry ? mediaUrl(packId, entry) : item.value;
  const slow = useSlowToLoad(url, ready || item.kind === 'text' || item.kind === 'html');
  const onError = () => setFailed(true);
  const onReady = () => setReady(true);

  if (failed) return <MediaTrouble url={url} failed />;
  const trouble = slow ? <MediaTrouble url={url} failed={false} /> : null;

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
            <img src={url} alt="" onError={onError} onLoad={onReady} className={layout.image} />
          </button>
          {trouble}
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
        <>
          <QuestionMedia
            kind={item.kind}
            url={url}
            follows={follows}
            {...(onControl ? { onControl } : {})}
            onFailed={onError}
            onReady={onReady}
            {...(onMediaEnded ? { onEnded: onMediaEnded } : {})}
          />
          {trouble}
        </>
      );
    // `html` is pack markup nobody's real pack uses yet; shown as plain text rather than
    // trusting a stranger's pack with `dangerouslySetInnerHTML` (D-43).
    default:
      return (
        <CopyableText text={item.value}>
          <p className="max-w-[34ch] text-balance font-ui font-semibold text-fg desk:text-xl phone:text-md">
            {read === undefined ? item.value : <ReadText text={item.value} read={read} />}
          </p>
        </CopyableText>
      );
  }
}
