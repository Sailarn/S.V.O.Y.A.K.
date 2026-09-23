import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import type { MediaKind } from '@/lib/media/mediaDeck';
import { useQuestionMedia } from '@/lib/media/useQuestionMedia';
import { useMediaSound } from '@/state/mediaSound';

const CLASS_OF: Record<MediaKind, string> = {
  audio: 'w-full max-w-sm',
  video: 'max-h-full max-w-full rounded-md',
};

/** One of a question's audio or video clips, played through the app's media deck (D-67) —
 *  started by the app, held while it must stand still, and, when a browser refuses to start
 *  it, a tap that does: turning the sound on for a video the browser let run muted, or
 *  playing an audio clip it would not start at all. */
export function QuestionMedia({
  kind,
  url,
  held,
  syncAt,
  onFailed,
  onEnded,
}: {
  kind: MediaKind;
  url: string;
  held: boolean;
  syncAt: number | undefined;
  onFailed: () => void;
  onEnded?: () => void;
}) {
  const { t } = useTranslation();
  const { sound, choose } = useMediaSound();
  const { container, blocked, unblock } = useQuestionMedia({
    kind,
    url,
    className: CLASS_OF[kind],
    held,
    syncAt,
    sound,
    onChoose: choose,
    onFailed,
    ...(onEnded ? { onEnded } : {}),
  });

  return (
    <div className="flex max-h-full max-w-full flex-col items-center gap-2">
      <div ref={container} className="flex max-h-full max-w-full justify-center" />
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
