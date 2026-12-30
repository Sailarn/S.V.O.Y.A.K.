import {
  isPointRight,
  type OpenQuestion,
  type PointQuestion,
  parseRightPoint,
  type RightPoint,
  spotFromAnswer,
  type TappedSpot,
  type VerdictOutcome,
} from '@svoyak/protocol';
import type { Pack } from '@svoyak/siq';
import { type GameRecord, liveQuestion, packQuestionOf } from './record.ts';
import { finishAllAnswer, judgeAnswer, markSeat } from './verdict.ts';
import { writingClosed } from './writing.ts';

/** The open picture-point question still to decide, with its right spot. */
function pointQuestionOf(
  game: GameRecord,
  pack: Pack,
): { open: OpenQuestion; point: PointQuestion; right: RightPoint } | null {
  const open = liveQuestion(game);
  if (!open?.point || open.reveal) return null;
  const right = parseRightPoint(packQuestionOf(game, pack, open)?.right[0]);
  return right ? { open, point: open.point, right } : null;
}

/** The seat holding the floor answers with a spot (D-106): judged at once by the tolerance,
 *  the same verdict the host's hand would give, and the tap kept for the table to see. */
export function answerPoint(
  game: GameRecord,
  pack: Pack,
  seatedSeats: number[],
  tap: { seat: number; spot: TappedSpot; now: number },
): { winnerSeat: number; price: number; correct: boolean } | null {
  const question = pointQuestionOf(game, pack);
  if (!question || question.open.allAnswer || question.open.race?.winnerSeat !== tap.seat) {
    return null;
  }

  const { point, right } = question;
  const correct = isPointRight(tap.spot, right, point.tolerance);
  point.taps.push({ seat: tap.seat, ...tap.spot, right: correct });
  const verdict = judgeAnswer(game, pack, seatedSeats, {
    outcome: correct ? 'right' : 'wrong',
    now: tap.now,
  });
  return verdict && { ...verdict, correct };
}

/** The host checks every spot of an everyone-answers picture-point question at once, once
 *  its writing is over (D-106): each seat judged by the tolerance — no spot sent is a wrong
 *  one — and every tap kept for the reveal. */
export function judgePoints(
  game: GameRecord,
  pack: Pack,
  now: number,
): { seat: number; outcome: VerdictOutcome; multiplier: number; price: number }[] {
  const question = pointQuestionOf(game, pack);
  if (!question?.open.allAnswer || !writingClosed(question.open, now)) return [];

  const { open, point, right } = question;
  for (const seat of open.allAnswer?.pending ?? []) {
    const spot = spotFromAnswer(open.answers[seat]);
    const correct = spot !== null && isPointRight(spot, right, point.tolerance);
    if (spot) point.taps.push({ seat, ...spot, right: correct });
    markSeat(game, { seat, outcome: correct ? 'right' : 'wrong', multiplier: 1 });
  }
  return finishAllAnswer(game, pack) ?? [];
}
