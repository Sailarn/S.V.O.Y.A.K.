import type { OpenQuestion } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { serverNow } from '@/net/connection';
import { promptAsRead, readingShare } from '@/screens/game/textReading';

/** The question's prompt as the table sees it while its text is read out (the room's
 *  `partialText`): growing every frame until all of it is shown, standing still while the
 *  game is paused, and whole once the buzzers or the writing are open — the host may open them early. */
export function useReadPrompt(open: OpenQuestion, pausedSince: number | null) {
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

  return reading && share < 1 ? promptAsRead(prompt, reading, share) : prompt;
}
