import {
  judgeGuess,
  type NumberQuestion,
  type OpenQuestion,
  parseNumber,
  type VerdictOutcome,
} from '@svoyak/protocol';
import type { Pack, Question } from '@svoyak/siq';
import { type GameRecord, liveQuestion, packQuestionOf } from './record.ts';
import { finishAllAnswer, judgeAnswer, markSeat } from './verdict.ts';
import { writingClosed } from './writing.ts';

/** A number question as it opens: how far off still counts, no guesses yet. Nothing for any
 *  other question, nor for one whose right answer is no number — that plays as a plain one,
 *  judged by the host. */
export function numberOf(question: Question): Pick<OpenQuestion, 'number'> {
  if (!question.number || parseNumber(question.right[0]) === null) return {};
  return { number: { deviation: question.number.deviation, guesses: [] } };
}

/** The open number question still to decide, with its right answer. */
function numberQuestionOf(
  game: GameRecord,
  pack: Pack,
): { open: OpenQuestion; number: NumberQuestion; rightAnswer: number } | null {
  const open = liveQuestion(game);
  if (!open?.number || open.reveal) return null;
  const rightAnswer = parseNumber(packQuestionOf(game, pack, open)?.right[0]);
  return rightAnswer === null ? null : { open, number: open.number, rightAnswer };
}

/** The seat holding the floor answers with a number: judged at once by the deviation, the
 *  same verdict the host's hand would give, and the guess kept for the table to see. */
export function answerNumber(
  game: GameRecord,
  pack: Pack,
  seatedSeats: number[],
  guess: { seat: number; value: number; now: number },
): { winnerSeat: number; price: number; correct: boolean } | null {
  const question = numberQuestionOf(game, pack);
  if (!question || question.open.allAnswer || question.open.race?.winnerSeat !== guess.seat) {
    return null;
  }

  const { number, rightAnswer } = question;
  const judged = judgeGuess(guess.value, rightAnswer, number.deviation);
  number.guesses.push({ seat: guess.seat, value: guess.value, ...judged });
  const verdict = judgeAnswer(game, pack, seatedSeats, {
    outcome: judged.right ? 'right' : 'wrong',
    now: guess.now,
  });
  return verdict && { ...verdict, correct: judged.right };
}

/** The host checks every number of an everyone-answers number question at once, once its
 *  writing is over: each seat judged by the deviation — no number sent is a wrong one — and
 *  every guess kept for the reveal. */
export function judgeNumbers(
  game: GameRecord,
  pack: Pack,
  now: number,
): { seat: number; outcome: VerdictOutcome; multiplier: number; price: number }[] {
  const question = numberQuestionOf(game, pack);
  if (!question?.open.allAnswer || !writingClosed(question.open, now)) return [];

  const { open, number, rightAnswer } = question;
  for (const seat of open.allAnswer?.pending ?? []) {
    const value = parseNumber(open.answers[seat]);
    const judged = value === null ? null : judgeGuess(value, rightAnswer, number.deviation);
    if (value !== null && judged) number.guesses.push({ seat, value, ...judged });
    markSeat(game, { seat, outcome: judged?.right ? 'right' : 'wrong', multiplier: 1 });
  }
  return finishAllAnswer(game, pack) ?? [];
}
