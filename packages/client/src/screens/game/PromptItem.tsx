import type { OpenQuestion } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { mediaUrl, packEntryOf } from '@/net/packs';
import { mediaHeld } from '@/screens/game/mediaHold';
import { QuestionMedia } from '@/screens/game/QuestionMedia';
import { Lightbox } from '@/screens/inspector/Lightbox';
import { useRoom } from '@/state/room';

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
  syncAt,
  compact,
  magnifiable = true,
  onMediaEnded,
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
  /** This item's clip has played to its end — for the question's own clips it waits for. */
  onMediaEnded?: () => void;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  // The question's own clips stand still while the host has the game paused, while somebody
  // who won the buzzer is answering, and once the answer is revealed; the answer's own
  // clips only for the pause (`mediaHeld`).
  const held = useRoom((state) => {
    const open = state.room?.game?.open;
    const paused = state.room?.game?.pausedSince != null;
    const part = syncAt === undefined ? 'answer' : 'question';
    return open ? mediaHeld({ open, paused, part }) : paused;
  });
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
    // Started by the app itself rather than `autoplay` (D-67): the host or the picker
    // choosing the question is what earns it, and a browser that still refuses gets a tap.
    case 'audio':
    case 'video':
      return (
        <QuestionMedia
          kind={item.kind}
          url={url}
          held={held}
          syncAt={syncAt}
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
