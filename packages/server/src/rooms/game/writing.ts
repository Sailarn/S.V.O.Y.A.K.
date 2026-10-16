import { type OpenQuestion, stepsRemain, type VerdictOutcome } from '@svoyak/protocol';
import { type GameRecord, liveQuestion } from './record.ts';

/** How long after the answer clock runs out a typed answer is still taken: a draft sent by
 *  the player's own device the moment the clock ran out is still in time. */
const LATE_DRAFT_MS = 2_000;

/** The host's «Далі», or the question's media ending (D-68), starts an everyone-answers
 *  question's writing (D-72): every seat taking part has the room's answer time to type.
 *  Waits for every stake first on an everyone-stakes question. Opens once. */
export function openWriting(game: GameRecord, answerSeconds: number, now = Date.now()): boolean {
  const open = liveQuestion(game);
  if (!open?.allAnswer || open.answerDeadline !== null || stepsRemain(open)) return false;
  open.answerDeadline = now + answerSeconds * 1000;
  return true;
}

function beforeDeadline(open: OpenQuestion, now: number): boolean {
  return open.answerDeadline === null || now <= open.answerDeadline + LATE_DRAFT_MS;
}

/** Whether this seat may type an answer right now: taking part in an everyone-answers
 *  question that is being written, or holding the floor alone on any other — except a
 *  lettered-options question, answered by tapping a choice. */
function mayWrite(open: OpenQuestion, seat: number, now: number): boolean {
  if (open.allAnswer) {
    return (
      open.answerDeadline !== null &&
      open.allAnswer.pending.includes(seat) &&
      beforeDeadline(open, now)
    );
  }
  return !open.options && open.race?.winnerSeat === seat && beforeDeadline(open, now);
}

/** A seat's typed answer (D-72), replacing any it sent before. Refused for a seat that may
 *  not write right now (`mayWrite`), or once the question is decided. */
export function submitAnswer(
  game: GameRecord,
  answer: { seat: number; text: string; now: number },
): boolean {
  const open = liveQuestion(game);
  if (!open || !mayWrite(open, answer.seat, answer.now)) return false;
  open.answers[answer.seat] = answer.text;
  return true;
}

/** An everyone-answers question's writing is over: its clock ran out, or every seat still
 *  waiting to be judged has sent an answer. Never before writing has opened. */
export function writingClosed(open: OpenQuestion, now: number): boolean {
  if (!open.allAnswer || open.answerDeadline === null) return false;
  const everyoneSent = open.allAnswer.pending.every((seat) => open.answers[seat] !== undefined);
  return now >= open.answerDeadline || everyoneSent;
}

/** The host ends an everyone-answers question's writing now rather than at its clock
 *  (D-132): the host's «Далі» while answers are being written moves on to judging, never
 *  past the question. Refused before writing has opened, or once its clock is over. */
export function endWriting(game: GameRecord, now: number): boolean {
  const open = liveQuestion(game);
  if (!open?.allAnswer || open.answerDeadline === null || now >= open.answerDeadline) {
    return false;
  }
  open.answerDeadline = now;
  return true;
}

/** Keeps a verdict on the seat's card for the rest of the question. */
export function recordVerdict(
  game: GameRecord,
  verdict: { seat: number; outcome: VerdictOutcome; delta: number },
): void {
  if (!game.open) return;
  game.open.verdicts[verdict.seat] = { outcome: verdict.outcome, delta: verdict.delta };
}
