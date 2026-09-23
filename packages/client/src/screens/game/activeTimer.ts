import type { GameRules, OpenQuestion } from '@svoyak/protocol';

/** Which of the table's two clocks (D-54) the stage's own ring should show right now, and
 *  that clock's own full window. Whoever currently holds the floor has their own personal
 *  `answerDeadline` — a fresh `answerSeconds` every time, so its window is always that same
 *  fixed length. Nobody holding it yet means the table's shared `thinkDeadline` is the one
 *  running instead, its own window always the room's own fixed `thinkSeconds` — never the
 *  length of the current armed stretch, which a re-arm after a pause can have pushed
 *  shorter than the original window: dividing by the stretch's own length would treat every
 *  re-arm as a fresh 100%, sweeping the ring from full down to the real position instead of
 *  simply resuming there. Neither clock shows once the question is decided, or before it
 *  has ever been armed at all. */
export function activeTimer(
  open: OpenQuestion | null | undefined,
  rules: GameRules,
): { deadline: number | null; totalMs: number } {
  if (!open || open.reveal) return { deadline: null, totalMs: 0 };
  if (open.race?.winnerSeat != null) {
    return { deadline: open.answerDeadline, totalMs: rules.answerSeconds * 1000 };
  }
  if (open.race && open.thinkDeadline !== null) {
    return { deadline: open.thinkDeadline, totalMs: rules.thinkSeconds * 1000 };
  }
  return { deadline: null, totalMs: 0 };
}
