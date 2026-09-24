import type { OpenQuestion } from '@svoyak/protocol';
import { useRef } from 'react';
import { PromptItem } from '@/screens/game/PromptItem';
import { stepOnScreen } from '@/screens/game/promptStep';

/** The step of the question's content that is up (D-80), and — for whoever cares (the host's
 *  screen, D-68) — one call once every clip that step waits for has played to its end. */
export function PromptList({
  packId,
  prompt,
  step,
  syncAt,
  compact = false,
  onAllMediaEnded,
}: {
  packId: string;
  prompt: OpenQuestion['prompt'];
  step: number;
  /** When this step came up: every device's media seeks against it. Left out once the
   *  question is decided and brought back to look at: its clips then play from the start,
   *  on this device alone. */
  syncAt?: number;
  compact?: boolean;
  onAllMediaEnded?: () => void;
}) {
  const onScreen = stepOnScreen(prompt, step);
  // What stays on screen from an earlier step is only ever a still, so every clip here is
  // this step's own.
  const waited = onScreen.filter(
    ({ item }) => (item.kind === 'audio' || item.kind === 'video') && item.waitForFinish,
  );
  // Keyed by the step's own moment, so each step starts counting afresh.
  const ended = useRef({ syncAt, items: new Set<number>() });
  if (ended.current.syncAt !== syncAt) ended.current = { syncAt, items: new Set() };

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
            {...(syncAt === undefined ? {} : { syncAt })}
            compact={compact}
            {...(counts && onAllMediaEnded ? { onMediaEnded: endedAt(index) } : {})}
          />
        );
      })}
    </>
  );
}
