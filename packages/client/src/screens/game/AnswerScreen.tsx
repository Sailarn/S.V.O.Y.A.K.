import type { OpenQuestion } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import type { Followed } from '@/lib/media/useQuestionMedia';
import { AnswerWithMedia } from '@/screens/game/AnswerWithMedia';
import { AnswerWords } from '@/screens/game/AnswerWords';
import { answerTextSize, partAnswer, sharesTheStage } from '@/screens/game/answerLayout';
import { InfoCard } from '@/screens/game/InfoCard';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import type { PointRing } from '@/screens/game/PointMarks';
import type { PointMarker } from '@/screens/game/PointPin';
import { PromptItem } from '@/screens/game/PromptItem';
import type { PlacedItem } from '@/screens/game/promptStep';
import { RevealedPoint } from '@/screens/game/RevealedPoint';
import { StepContent } from '@/screens/game/StepContent';

type Revealed = NonNullable<OpenQuestion['reveal']>;

/** The answer's content numbered by its place in it — the pack's own fixed order. */
const placed = (content: Revealed['content']): PlacedItem[] =>
  content.map((item, index) => ({ item, index }));

/** Under the largest type, so a sentence and its clip each have a fair part of the stage. */
const SENTENCE_SIZE = 'text-far-md';

/** The answer as its own screen, in place of the question once it is decided (D-83),
 *  SIGame's way: the right answer large; the pack's own answer content — a picture, a clip,
 *  text (a "complicated answer") — under it, playing from its start; for lettered options,
 *  the right option itself rather than just its letter; and the author's note. The seat
 *  that answered it right sees that here too. When the answer content has words of its own,
 *  they stand in for the short answer, sized to their length (D-94). Those words, or a right
 *  answer too long for a line, share the stage with the clip or picture (D-248). */
export function AnswerScreen({
  packId,
  reveal,
  options,
  answeredRight,
  follows,
  onControl,
  point,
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
  /** A picture-point question's picture, its right spot ringed and every tap on it (D-106):
   *  it stands in for the right answer, which is only the spot's numbers. */
  point?: {
    url: string;
    markers: PointMarker[];
    ring: PointRing;
  };
}) {
  const { t } = useTranslation();
  // The answer's clips follow the shared playback, the host driving it (D-88).
  const answerMedia = { ...(follows ? { follows } : {}), ...(onControl ? { onControl } : {}) };
  const rightOptions = (options ?? []).filter((option) => reveal.right.includes(option.label));
  const parts = partAnswer(reveal.content);
  const ownWords = parts.words.map((item) => item.value);
  // Lettered options answer with the option itself; otherwise the answer's own words, when
  // it has some, stand in for the short one (D-94).
  const detailed = rightOptions.length === 0 && ownWords.length > 0;
  const short = rightOptions.length === 0 && !detailed && !point && reveal.right.length > 0;
  const sharing = parts.media.length > 0 && (detailed || (short && sharesTheStage(reveal.right)));
  const words = detailed ? (
    <AnswerWords texts={ownWords} size={answerTextSize(ownWords.join('').length)} />
  ) : short ? (
    <AnswerWords texts={reveal.right} size={sharing ? SENTENCE_SIZE : 'text-far-lg'} />
  ) : null;
  const contentOf = (content: Revealed['content']) => (
    <StepContent
      entries={placed(content)}
      render={({ item, index }) => (
        <PromptItem key={index} {...{ packId, item, ...answerMedia }} imageLayout="fill" />
      )}
    />
  );

  return (
    // Exactly the stage's height: its images fill what the text leaves them, never more.
    <div className="relative flex h-full min-h-0 w-full flex-col items-center justify-center gap-3 text-center">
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
            <div
              key={option.label}
              className={cn(
                'flex min-h-0 w-full flex-col items-center gap-2',
                // Only a picture needs the room; a letter alone stays centred.
                option.content.some((item) => item.kind === 'image') && 'flex-1',
              )}
            >
              <span className="font-bold font-display text-far-lg text-gold-400 tracking-display">
                {option.label}
              </span>
              {option.content.map((item, index) => (
                // The pack's own fixed content for the option.
                // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                <PromptItem key={index} packId={packId} item={item} imageLayout="fill" />
              ))}
            </div>
          ))
        : null}
      {sharing ? (
        <AnswerWithMedia
          words={words}
          media={contentOf(parts.media)}
          onPhone={detailed ? 'strip' : 'stack'}
        />
      ) : (
        words
      )}
      {point ? <RevealedPoint url={point.url} markers={point.markers} ring={point.ring} /> : null}
      {detailed || sharing ? null : contentOf(reveal.content)}
      {reveal.comment ? (
        // Usually the authors and sources: kept to a corner, for whoever wants them.
        <span className="absolute top-0 right-0">
          <InfoCard trigger={{ label: t('board.answerNote'), icon: 'info', corner: true }}>
            {() => (
              <p className="whitespace-pre-line text-left text-fg-secondary">{reveal.comment}</p>
            )}
          </InfoCard>
        </span>
      ) : null}
    </div>
  );
}
