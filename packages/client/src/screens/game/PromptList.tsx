import type { OpenQuestion } from '@svoyak/protocol';
import { useRef } from 'react';
import { cn } from '@/lib/cn';
import type { Followed } from '@/lib/media/useQuestionMedia';
import { answerTextSize } from '@/screens/game/answerLayout';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import { PromptItem } from '@/screens/game/PromptItem';
import { isHostLine, lineAt, lineBeside, stepOnScreen } from '@/screens/game/promptStep';
import { StepContent } from '@/screens/game/StepContent';

/** The step of the question's content that is up (D-80), and — for whoever cares (the host's
 *  screen, D-68) — one call once every clip that step waits for has played to its end. */
export function PromptList({
  packId,
  prompt,
  step,
  follows,
  onControl,
  withOptions = false,
  onAllMediaEnded,
}: {
  packId: string;
  prompt: OpenQuestion['prompt'];
  step: number;
  /** The shared playback its clips follow (D-88). Left out once the question is decided
   *  and brought back to look at: its clips are then this device's own to play. */
  follows?: Followed;
  /** The host's controls over that playback; absent for everyone else. */
  onControl?: MediaBarMode & { kind: 'host' };
  /** An `options` question's own pictures sit above its choices (small on a phone);
   *  otherwise they take whatever room the stage has left. */
  withOptions?: boolean;
  onAllMediaEnded?: () => void;
}) {
  const onScreen = stepOnScreen(prompt, step);
  // What stays on screen from an earlier step is only ever a still, so every clip here is
  // this step's own.
  const waited = onScreen.filter(
    ({ item }) => (item.kind === 'audio' || item.kind === 'video') && item.waitForFinish,
  );
  // Keyed by the step, so each step starts counting afresh.
  const ended = useRef({ step, items: new Set<number>() });
  if (ended.current.step !== step) ended.current = { step, items: new Set() };

  const endedAt = (index: number) => () => {
    ended.current.items.add(index);
    if (ended.current.items.size === waited.length) onAllMediaEnded?.();
  };

  const shown = ({ item, index }: (typeof onScreen)[number]) => {
    const counts = waited.some((entry) => entry.index === index);
    return (
      <PromptItem
        key={index}
        packId={packId}
        item={item}
        {...(follows ? { follows } : {})}
        {...(onControl ? { onControl } : {})}
        imageLayout={withOptions ? 'withOptions' : 'fill'}
        {...(counts && onAllMediaEnded ? { onMediaEnded: endedAt(index) } : {})}
      />
    );
  };

  if (withOptions) return <>{onScreen.map(shown)}</>;
  if (!lineBeside(prompt)) return <StepContent entries={onScreen} render={shown} />;

  // The host's line leads into what the screen shows, and stays beside it (D-95): on the
  // left of a big screen, on top of a phone's — the clip or picture taking the rest.
  const line = lineAt(prompt, step);
  return (
    // Both columns stretch to the full height — the clip's column needs a height to fit
    // into; each centres its own content.
    <div className="flex min-h-0 w-full flex-1 gap-4 desk:flex-row phone:flex-col">
      <div className="flex shrink-0 items-center justify-center desk:w-2/5">
        {line ? (
          <p
            className={cn(
              'whitespace-pre-line text-balance font-semibold font-ui text-fg phone:text-md',
              answerTextSize(line.item.value.length),
            )}
          >
            {line.item.value}
          </p>
        ) : null}
      </div>
      <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-3">
        <StepContent entries={onScreen.filter((entry) => !isHostLine(entry.item))} render={shown} />
      </div>
    </div>
  );
}
