import type { OpenQuestion } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import type { Followed } from '@/lib/media/useQuestionMedia';
import { mediaUrl, packEntryOf } from '@/net/packs';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import { QuestionMedia } from '@/screens/game/QuestionMedia';
import { Lightbox } from '@/screens/inspector/Lightbox';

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

export function PromptItem({
  packId,
  item,
  follows,
  onControl,
  compact,
  onMediaEnded,
}: {
  packId: string;
  item: OpenQuestion['prompt'][number];
  /** The shared playback its clip follows (D-88); absent for one this device plays on its
   *  own — a question looked back at after its answer. */
  follows?: Followed;
  /** The host's controls over that playback; absent for everyone else. */
  onControl?: MediaBarMode & { kind: 'host' };
  /** An `options` question shares the stage with the choices themselves, so its own image
   *  sits small, next to them, rather than filling the space the way one with nothing else
   *  to show does — a tap still opens it full-size (`Lightbox`), so shrinking it costs
   *  nothing. */
  compact?: boolean;
  /** This item's clip has played to its end — for the question's own clips it waits for. */
  onMediaEnded?: () => void;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const entry = packEntryOf(item);
  const url = entry ? mediaUrl(packId, entry) : item.value;
  const onError = () => setFailed(true);

  if (failed) return <FailedMedia />;

  switch (item.kind) {
    case 'image': {
      const sizeClass = cn(
        'max-h-full max-w-full rounded-md object-contain',
        compact && 'max-h-28 max-w-28 desk:max-h-40 desk:max-w-40',
      );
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
