import type { OpenQuestion } from '@svoyak/protocol';

type WritingQuestion = Pick<
  OpenQuestion,
  'allAnswer' | 'answerDeadline' | 'answers' | 'race' | 'reveal' | 'options' | 'secretPrice'
>;

/** Where an everyone-answers question's writing stands (D-72): not opened yet, running,
 *  or over — the clock ran out, or every seat still waiting has sent. `none` for a question
 *  answered by one seat at a time. The same rule the server judges by. */
export function writingState(
  open: WritingQuestion,
  now: number,
): 'none' | 'notOpen' | 'writing' | 'closed' {
  if (!open.allAnswer) return 'none';
  if (open.answerDeadline === null) return 'notOpen';
  const everyoneSent = open.allAnswer.pending.every((seat) => seat in open.answers);
  return now >= open.answerDeadline || everyoneSent ? 'closed' : 'writing';
}

/** Whether this seat may type an answer right now (D-72): a waiting seat while everyone
 *  writes, or the seat holding the floor alone — not on a lettered-options question (a tap
 *  answers it), not while a secret question's price is still open, never once decided. */
export function mayWrite(open: WritingQuestion, at: { seat: number; now: number }): boolean {
  if (open.reveal) return false;
  if (open.allAnswer) {
    return writingState(open, at.now) === 'writing' && open.allAnswer.pending.includes(at.seat);
  }
  const inTime = open.answerDeadline === null || at.now < open.answerDeadline;
  return (
    !open.options &&
    open.secretPrice?.chosen !== null &&
    open.race?.winnerSeat === at.seat &&
    inTime
  );
}

/** Whether this seat has a place to type on this question (D-72): every seat taking part
 *  in an everyone-answers question once writing has opened, or the seat holding the floor
 *  alone — never for a lettered-options question, answered by a tap instead. The field stays
 *  shown, locked, once the clock runs out, so the answer sent is still there to read. */
export function writesHere(open: OpenQuestion, seat: number): boolean {
  if (open.reveal) return false;
  if (open.allAnswer) {
    return (
      open.answerDeadline !== null &&
      (open.allAnswer.pending.includes(seat) || seat in open.answers)
    );
  }
  return !open.options && open.race?.winnerSeat === seat && open.secretPrice?.chosen !== null;
}
