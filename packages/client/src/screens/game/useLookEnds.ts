import type { GameView } from '@svoyak/protocol';
import { useEffect, useRef } from 'react';
import { useFinishedQuestion } from '@/state/finishedQuestion';

/** The cell being played, as a value that changes with every new question; null on the board. */
function cellPlayed(game: GameView | null): string | null {
  const open = game?.open;
  return open ? `${game.roundIndex}:${open.themeIndex}:${open.questionIndex}` : null;
}

/** A new question closes the finished one being looked at (D-241), so its buzzer is never
 *  missed behind it; `onClosed` clears whatever else that look had opened. One opened during
 *  a question stays: whoever did it knew. */
export function useLookEnds(game: GameView | null, onClosed: () => void): void {
  const latest = useRef(onClosed);
  latest.current = onClosed;
  const cell = cellPlayed(game);

  useEffect(() => {
    const { heading, close } = useFinishedQuestion.getState();
    if (cell === null || heading === null) return;
    close();
    latest.current();
  }, [cell]);
}
