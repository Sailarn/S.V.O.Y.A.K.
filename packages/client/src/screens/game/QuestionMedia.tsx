import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { cn } from '@/lib/cn';
import type { MediaKind } from '@/lib/media/mediaDeck';
import { type Followed, useQuestionMedia } from '@/lib/media/useQuestionMedia';
import { onceReady } from '@/lib/media/useSlowToLoad';
import { MediaBar, type MediaBarMode } from '@/screens/game/MediaBar';
import { useMediaSound } from '@/state/mediaSound';

const CLASS_OF: Record<MediaKind, string> = {
  audio: 'hidden',
  video: 'h-full w-full rounded-md object-contain',
};

/** A video takes the room its box has left — never more, so nothing scrolls — up to a
 *  width that still reads as a clip rather than the whole screen: a phone's player width,
 *  a big screen's much wider. Audio is the player bar alone, at its own size. */
const BOX_OF: Record<MediaKind, { player: string; clip: string }> = {
  audio: { player: 'max-w-md', clip: '' },
  video: {
    player: 'min-h-0 max-w-md flex-1 desk:max-w-5xl',
    clip: 'min-h-0 w-full flex-1',
  },
};

/** One of a question's audio or video clips, played through the app's media deck (D-67)
 *  under the app's own player (D-88): following the shared playback the host drives, or —
 *  looked back at after the answer — played on this device alone. When a browser refuses to
 *  start it, a tap does: turning the sound on for a video it let run muted, or playing an
 *  audio clip it would not start at all. */
export function QuestionMedia({
  kind,
  url,
  follows,
  onControl,
  onFailed,
  onReady,
  onEnded,
}: {
  kind: MediaKind;
  url: string;
  follows: Followed | undefined;
  /** The host's controls over the shared playback; absent for everyone else. */
  onControl?: MediaBarMode & { kind: 'host' };
  onFailed: () => void;
  /** The clip can play: it has loaded enough to start. */
  onReady: () => void;
  onEnded?: () => void;
}) {
  const { t } = useTranslation();
  const { sound, choose } = useMediaSound();
  const { container, element, blocked, unblock, playHere, detach } = useQuestionMedia({
    kind,
    url,
    className: CLASS_OF[kind],
    follows,
    sound,
    onChoose: choose,
    onFailed,
    ...(onEnded ? { onEnded } : {}),
  });
  // Once per element, not again for every render's new callback.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useEffect(() => onceReady(element, onReady), [element]);
  const follower: MediaBarMode = { kind: 'follower', onPlay: playHere, onDetach: detach };
  const mode: MediaBarMode = follows ? (onControl ?? follower) : { kind: 'own' };

  return (
    <div className={cn('flex max-h-full w-full flex-col items-center gap-2', BOX_OF[kind].player)}>
      <div
        ref={container}
        className={cn('flex max-h-full max-w-full justify-center', BOX_OF[kind].clip)}
      />
      <MediaBar element={element} mode={mode} />
      {blocked === 'none' ? null : (
        <Button
          variant="primary"
          size="sm"
          icon={blocked === 'sound' ? 'volume-2' : 'play'}
          onClick={unblock}
        >
          {blocked === 'sound' ? t('board.media.turnSoundOn') : t('board.media.play')}
        </Button>
      )}
    </div>
  );
}
