import type { OpenQuestion } from '@svoyak/protocol';
import { answererPrice } from '@/screens/game/answererPrice';

/** What a right and a wrong verdict move the answerer's score by — the same rule the server
 *  scores with, so the host's buttons never promise one number and apply another. A noRisk
 *  question never costs anything; a stake question always costs the bid (D-52), whatever
 *  the room's own penalty rule says. */
export function verdictAmounts(
  open: Pick<OpenQuestion, 'kind' | 'stake' | 'secretPrice'>,
  boardPrice: number,
  penalty: boolean,
): { right: number; wrong: number } {
  const price = answererPrice(open, boardPrice);
  const costsOnWrong = open.kind === 'stake' || (penalty && open.kind !== 'noRisk');
  return { right: price, wrong: costsOnWrong ? price : 0 };
}

/** What judging one seat of an everyone-answers question moves that seat's score by: the
 *  board price for `forAll` (lost only under the penalty rule), the seat's own stake for
 *  `stakeAll` and the final — always at risk (D-52). */
export function seatVerdictAmounts(
  open: Pick<OpenQuestion, 'kind' | 'stakeAll'>,
  judged: { seat: number; boardPrice: number; penalty: boolean },
): { right: number; wrong: number } {
  if (open.stakeAll) {
    const stake = open.stakeAll.stakes[judged.seat] ?? 0;
    return { right: stake, wrong: stake };
  }
  return { right: judged.boardPrice, wrong: judged.penalty ? judged.boardPrice : 0 };
}

/** The host's multiplier (handoff: JudgePad) applied to both outcomes, in whole points —
 *  the same rounding the server scores with. */
export function withMultiplier(
  amounts: { right: number; wrong: number },
  multiplier: number,
): { right: number; wrong: number } {
  return {
    right: Math.round(amounts.right * multiplier),
    wrong: Math.round(amounts.wrong * multiplier),
  };
}
