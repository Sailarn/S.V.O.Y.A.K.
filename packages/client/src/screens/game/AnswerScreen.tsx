import type { OpenQuestion } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import type { Followed } from '@/lib/media/useQuestionMedia';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import { PromptItem } from '@/screens/game/PromptItem';

type Revealed = NonNullable<OpenQuestion['reveal']>;

/** The answer as its own screen, in place of the question once it is decided (D-83),
 *  SIGame's way: the right answer large; the pack's own answer content — a picture, a clip,
 *  text (a "complicated answer") — under it, playing from its start; for lettered options,
 *  the right option itself rather than just its letter; and the author's note. The seat
 *  that answered it right sees that here too. */
export function AnswerScreen({
  packId,
  reveal,
  options,
  answeredRight,
  follows,
  onControl,
}: {
  packId: string;
  reveal: Revealed;
  options: OpenQuestion['options'];
  /** This viewer's own seat answered it right. */
  answeredRight: boolean;
  /** The shared playback the answer's clip follows (D-88). */
  follows?: Followed;
  /** The host's controls over it; absent for everyone else. */
  onControl?: MediaBarMode & { kind: 'host' };
}) {
  const { t } = useTranslation();
  // The answer's clips follow the shared playback, the host driving it (D-88).
  const answerMedia = { ...(follows ? { follows } : {}), ...(onControl ? { onControl } : {}) };
  const rightOptions = (options ?? []).filter((option) => reveal.right.includes(option.label));

  return (
    <div className="flex min-h-full w-full flex-col items-center justify-center gap-3 text-center">
      {answeredRight ? (
        <span className="flex items-center gap-1.5 font-bold text-(--cyan-400)">
          <Icon name="check" size={16} />
          {t('board.buzz.won')}
        </span>
      ) : (
        <span className="sv-label text-fg-muted">{t('board.reveal')}</span>
      )}
      {rightOptions.length > 0
        ? rightOptions.map((option) => (
            <div key={option.label} className="flex flex-col items-center gap-2">
              <span className="font-bold font-display text-far-lg text-gold-400 tracking-display">
                {option.label}
              </span>
              {option.content.map((item, index) => (
                // The pack's own fixed content for the option.
                // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                <PromptItem key={index} packId={packId} item={item} />
              ))}
            </div>
          ))
        : reveal.right.map((answer) => (
            <p
              key={answer}
              className="font-bold font-display text-far-lg text-gold-400 tracking-display"
            >
              {answer}
            </p>
          ))}
      {reveal.content.map((item, index) => (
        // The pack's own fixed answer content, in its own order.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above.
        <PromptItem key={index} packId={packId} item={item} {...answerMedia} />
      ))}
      {reveal.comment ? (
        <p className="max-w-xl whitespace-pre-line text-fg-secondary text-sm">{reveal.comment}</p>
      ) : null}
    </div>
  );
}
