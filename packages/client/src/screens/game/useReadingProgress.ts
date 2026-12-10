import type { OpenQuestion } from '@svoyak/protocol';
import type { ContentItem } from '@svoyak/siq';
import { createContext, useEffect, useState } from 'react';
import { serverNow } from '@/net/connection';
import { charactersRead, readingShare } from '@/screens/game/textReading';

/** How far each text item of the question is read out, for its words to show that much;
 *  null, or an item missing from it, shows whole. */
export const ReadingProgress = createContext<ReadonlyMap<ContentItem, number> | null>(null);

/** How far the question's text is read out while the room reads it (`partialText`):
 *  moving every frame until all of it is shown, standing still while the game is paused,
 *  and null once it is whole or the buzzers or the writing are open — the host may open
 *  them early. */
export function useReadingProgress(
  open: OpenQuestion,
  pausedSince: number | null,
): ReadonlyMap<ContentItem, number> | null {
  const { reading, prompt, race, answerDeadline } = open;
  const opened = race !== null || answerDeadline !== null || open.reveal !== null;
  const shareAt = () => {
    if (!reading || opened) return 1;
    return readingShare(reading, pausedSince ?? serverNow());
  };
  const [share, setShare] = useState(shareAt);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the reading's own moments drive it.
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const next = shareAt();
      setShare(next);
      if (next < 1 && pausedSince === null) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [reading?.startedAt, reading?.until, opened, pausedSince]);

  return reading && share < 1 ? charactersRead(prompt, reading, share) : null;
}
