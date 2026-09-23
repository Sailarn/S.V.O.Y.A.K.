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
