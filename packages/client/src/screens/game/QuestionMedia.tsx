import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import type { MediaKind } from '@/lib/media/mediaDeck';
import { type Followed, useQuestionMedia } from '@/lib/media/useQuestionMedia';
import { MediaBar, type MediaBarMode } from '@/screens/game/MediaBar';
import { useMediaSound } from '@/state/mediaSound';

const CLASS_OF: Record<MediaKind, string> = {
  audio: 'hidden',
  video: 'max-h-full max-w-full rounded-md',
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
  onEnded,
}: {
  kind: MediaKind;
  url: string;
  follows: Followed | undefined;
  /** The host's controls over the shared playback; absent for everyone else. */
  onControl?: MediaBarMode & { kind: 'host' };
  onFailed: () => void;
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
  const follower: MediaBarMode = { kind: 'follower', onPlay: playHere, onDetach: detach };
  const mode: MediaBarMode = follows ? (onControl ?? follower) : { kind: 'own' };

  return (
    <div className="flex max-h-full w-full max-w-md flex-col items-center gap-2">
      <div ref={container} className="flex max-h-full max-w-full justify-center" />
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
