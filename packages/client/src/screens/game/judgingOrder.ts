import type { AllAnswerState } from '@svoyak/protocol';

function unmarked(allAnswer: AllAnswerState, seat: number): boolean {
  return allAnswer.marks?.[seat] === undefined;
}

/** The seat the host's judging pad is on during an everyone-answers question (D-132): the
 *  one the host chose, while it is still taking part, or else the first without a mark. */
export function seatOnPad(allAnswer: AllAnswerState, chosen: number | null): number | null {
  if (chosen !== null && allAnswer.pending.includes(chosen)) return chosen;
  return allAnswer.pending.find((seat) => unmarked(allAnswer, seat)) ?? null;
}

/** Where the pad moves after a verdict on `judged`: the next seat without a mark, in seat
 *  order and round past the last; null when every other seat has one. */
export function seatAfter(allAnswer: AllAnswerState, judged: number): number | null {
  const { pending } = allAnswer;
  const at = pending.indexOf(judged);
  const onward = [...pending.slice(at + 1), ...pending.slice(0, at)];
  return onward.find((seat) => unmarked(allAnswer, seat)) ?? null;
}
