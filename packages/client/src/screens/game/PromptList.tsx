import type { OpenQuestion } from '@svoyak/protocol';
import { useRef } from 'react';
import { playableCount } from '@/screens/game/armAfterMedia';
import { PromptItem } from '@/screens/game/PromptItem';

/** The question's own content, in pack order, and — for whoever cares (the host's screen,
 *  D-68) — one call once every clip the question waits for has played to its end. The
 *  list is the pack's fixed own order, so each item's position is its stable key. */
export function PromptList({
  packId,
  prompt,
  shownAt,
  compact = false,
  onAllMediaEnded,
}: {
  packId: string;
  prompt: OpenQuestion['prompt'];
  shownAt: number;
  compact?: boolean;
  onAllMediaEnded?: () => void;
}) {
  // Keyed by the question's own opening moment, so a new question starts counting afresh.
  const ended = useRef({ shownAt, items: new Set<number>() });
  if (ended.current.shownAt !== shownAt) ended.current = { shownAt, items: new Set() };
  const waitsFor = playableCount(prompt);

  const endedAt = (index: number) => () => {
    ended.current.items.add(index);
    if (ended.current.items.size === waitsFor) onAllMediaEnded?.();
  };

  return (
    <>
      {prompt.map((item, index) => {
        const counts =
          (item.kind === 'audio' || item.kind === 'video') && item.waitForFinish !== false;
        return (
          <PromptItem
            // The pack's own fixed order, never reordered: the position is a stable key.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
            key={index}
            packId={packId}
            item={item}
            syncAt={shownAt}
            compact={compact}
            {...(counts && onAllMediaEnded ? { onMediaEnded: endedAt(index) } : {})}
          />
        );
      })}
    </>
  );
}
