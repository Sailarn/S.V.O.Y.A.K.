import type { OpenQuestion, PointSpot } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { CopyableText } from '@/components/feedback/CopyableText';
import { cn } from '@/lib/cn';
import type { Followed } from '@/lib/media/useQuestionMedia';
import { answerTextSize, partAnswer } from '@/screens/game/answerLayout';
import { InfoCard } from '@/screens/game/InfoCard';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import type { PointMarker } from '@/screens/game/PointPicture';
import { PromptItem } from '@/screens/game/PromptItem';
import type { PlacedItem } from '@/screens/game/promptStep';
import { RevealedPoint } from '@/screens/game/RevealedPoint';
import { StepContent } from '@/screens/game/StepContent';

type Revealed = NonNullable<OpenQuestion['reveal']>;

/** The answer's content numbered by its place in it — the pack's own fixed order. */
const placed = (content: Revealed['content']): PlacedItem[] =>
  content.map((item, index) => ({ item, index }));

/** A "complicated" answer with words of its own (D-94): those words, sized to their
 *  length, in place of the short right answer that usually says the same. Beside its clip
 *  or picture on a big screen; on a phone, a strip to swipe — the words first, the clip
 *  peeking in from the side. */
function DetailedAnswer({
  packId,
  content,
  media,
}: {
  packId: string;
  content: Revealed['content'];
  media: { follows?: Followed; onControl?: MediaBarMode & { kind: 'host' } };
}) {
  const { words, media: rest } = partAnswer(content);
  const size = answerTextSize(words.reduce((total, item) => total + item.value.length, 0));
  const said = (
    <div className="flex flex-col items-center justify-center gap-2">
      {words.map((item, index) => (
        // The pack's own fixed answer content, in its own order.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above.
        <CopyableText key={index} text={item.value}>
          <p className={cn(ANSWER_WORDS, size)}>{item.value}</p>
        </CopyableText>
      ))}
    </div>
  );
  if (rest.length === 0) return said;

  return (
    // Both columns stretch to the full height — the clip's column needs a height to fit
    // into; each centres its own content.
    <div className="flex min-h-0 w-full flex-1 gap-4 phone:snap-x phone:snap-mandatory phone:overflow-x-auto">
      <div className="flex shrink-0 items-center justify-center desk:w-2/5 phone:w-[85%] phone:snap-center">
        {said}
      </div>
      <div className="flex min-h-0 shrink-0 flex-col items-center justify-center gap-2 desk:flex-1 desk:shrink phone:w-[85%] phone:snap-center">
        <StepContent
          entries={placed(rest)}
          render={({ item, index }) => (
            <PromptItem key={index} packId={packId} item={item} imageLayout="fill" {...media} />
          )}
        />
      </div>
    </div>
  );
}

const ANSWER_WORDS =
  'whitespace-pre-line text-balance font-bold font-display text-gold-400 tracking-display';

/** The answer as its own screen, in place of the question once it is decided (D-83),
 *  SIGame's way: the right answer large; the pack's own answer content — a picture, a clip,
 *  text (a "complicated answer") — under it, playing from its start; for lettered options,
 *  the right option itself rather than just its letter; and the author's note. The seat
 *  that answered it right sees that here too. When the answer content has words of its own,
 *  they stand in for the short answer (`DetailedAnswer`, D-94). */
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
    ring: PointSpot & { tolerance: number; ratio: number };
  };
}) {
  const { t } = useTranslation();
  // The answer's clips follow the shared playback, the host driving it (D-88).
  const answerMedia = { ...(follows ? { follows } : {}), ...(onControl ? { onControl } : {}) };
  const rightOptions = (options ?? []).filter((option) => reveal.right.includes(option.label));
  // Lettered options answer with the option itself; otherwise the answer's own words, when
  // it has some, stand in for the short one (D-94).
  const detailed = rightOptions.length === 0 && partAnswer(reveal.content).words.length > 0;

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
      {detailed ? (
        <DetailedAnswer packId={packId} content={reveal.content} media={answerMedia} />
      ) : null}
      {point ? <RevealedPoint url={point.url} markers={point.markers} ring={point.ring} /> : null}
      {rightOptions.length === 0 && !detailed && !point
        ? reveal.right.map((answer) => (
            <CopyableText key={answer} text={answer}>
              <p className={cn(ANSWER_WORDS, 'text-far-lg')}>{answer}</p>
            </CopyableText>
          ))
        : null}
      {detailed ? null : (
        <StepContent
          entries={placed(reveal.content)}
          render={({ item, index }) => (
            <PromptItem key={index} {...{ packId, item, ...answerMedia }} imageLayout="fill" />
          )}
        />
      )}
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
