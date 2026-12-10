import { type OpenQuestion, optionsShown } from '@svoyak/protocol';
import { cn } from '@/lib/cn';
import type { Followed } from '@/lib/media/useQuestionMedia';
import { AnswerOptions } from '@/screens/game/AnswerOptions';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import { PromptList } from '@/screens/game/PromptList';
import { ReadingProgress, useReadingProgress } from '@/screens/game/useReadingProgress';

/** The question being played: its prompt, step by step, and its lettered choices when it
 *  has them — the seat holding the floor taps one; everyone else sees them read-only. */
export function LivePrompt({
  packId,
  open,
  live,
  canSelect,
  onSelectAnswer,
  onMediaEnded,
  pausedSince,
}: {
  packId: string;
  open: OpenQuestion;
  /** When the game was paused, for text being read out to stand still at. */
  pausedSince: number | null;
  /** The shared playback the clips follow, and the host's hold on it (D-88). */
  live: { follows?: Followed; onControl?: MediaBarMode & { kind: 'host' } };
  canSelect: boolean;
  onSelectAnswer: (label: string) => void;
  onMediaEnded?: () => void;
}) {
  const { options, wrongLabels, reveal, prompt } = open;
  const progress = useReadingProgress(open, pausedSince);
  const promptHasImage = prompt.some((item) => item.kind === 'image');
  return (
    <ReadingProgress.Provider value={progress}>
      <div
        className={cn(
          // Centred while it fits; taller than the screen, it starts at the top and
          // scrolls — plain centring would push its top out of reach.
          'flex min-h-0 flex-1 gap-4 overflow-y-auto p-2',
          // Room under the content for the corner button once it is there.
          reveal && 'pb-12',
          options
            ? 'flex-col items-center justify-center-safe phone:text-center'
            : 'flex-col items-center justify-center-safe text-center',
        )}
      >
        {options ? (
          <>
            {prompt.length > 0 ? (
              // A picture takes the room above the choices on a big screen; text keeps
              // its own size.
              <div
                className={cn(
                  'flex shrink-0 flex-col items-center gap-3',
                  promptHasImage && 'desk:min-h-0 desk:w-full desk:flex-1 desk:shrink',
                )}
              >
                <PromptList
                  packId={packId}
                  prompt={prompt}
                  step={open.step}
                  {...live}
                  withOptions
                  {...(onMediaEnded ? { onAllMediaEnded: onMediaEnded } : {})}
                />
              </div>
            ) : null}
            <AnswerOptions
              packId={packId}
              options={options}
              correctLabels={reveal?.right ?? []}
              wrongLabels={wrongLabels}
              interactive={canSelect}
              shown={optionsShown(open)}
              onSelect={onSelectAnswer}
            />
          </>
        ) : (
          <PromptList
            packId={packId}
            prompt={prompt}
            step={open.step}
            {...live}
            {...(onMediaEnded ? { onAllMediaEnded: onMediaEnded } : {})}
          />
        )}
      </div>
    </ReadingProgress.Provider>
  );
}
