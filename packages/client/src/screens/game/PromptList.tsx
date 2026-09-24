import type { OpenQuestion } from '@svoyak/protocol';
import { useRef } from 'react';
import type { Followed } from '@/lib/media/useQuestionMedia';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import { PromptItem } from '@/screens/game/PromptItem';
import { stepOnScreen } from '@/screens/game/promptStep';

/** The step of the question's content that is up (D-80), and — for whoever cares (the host's
 *  screen, D-68) — one call once every clip that step waits for has played to its end. */
export function PromptList({
  packId,
  prompt,
  step,
  follows,
  onControl,
  compact = false,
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
  compact?: boolean;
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

  return (
    <>
      {onScreen.map(({ item, index }) => {
        const counts = waited.some((entry) => entry.index === index);
        return (
          <PromptItem
            key={index}
            packId={packId}
            item={item}
            {...(follows ? { follows } : {})}
            {...(onControl ? { onControl } : {})}
            compact={compact}
            {...(counts && onAllMediaEnded ? { onMediaEnded: endedAt(index) } : {})}
          />
        );
      })}
    </>
  );
}
