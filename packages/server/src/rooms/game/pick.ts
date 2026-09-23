import type { Pack, PriceRange } from '@svoyak/siq';
import { boardCellOf, type Cell, type GameRecord, packQuestionOf } from './record.ts';

/** The picker first, then the rest of the seated seats in ascending order, wrapping — a
 *  `stake` auction's own turn order (D-52), and where a `pickerSeat` outside `seatedSeats`
 *  (nobody left in that seat) simply falls back to seat order as it stands. */
function biddingOrder(seatedSeats: number[], pickerSeat: number | null): number[] {
  const sorted = [...seatedSeats].sort((left, right) => left - right);
  const pickerIndex = pickerSeat === null ? -1 : sorted.indexOf(pickerSeat);
  if (pickerIndex === -1) return sorted;
  return [...sorted.slice(pickerIndex), ...sorted.slice(0, pickerIndex)];
}

/** The pack's own bid range (D-52): a pack that sets none uses the board's own price as
 *  both the minimum and the step, so the auction opens at the cell's price and rises by
 *  it, rather than inventing an unrelated scale. `maximum` is `null` for no ceiling —
 *  never `Infinity`, which crosses the wire to the client as JSON. */
function stakeRange(
  range: PriceRange | undefined,
  boardPrice: number,
): { minimum: number; maximum: number | null; step: number } {
  return {
    minimum: range && range.minimum > 0 ? range.minimum : boardPrice,
    maximum: range && range.maximum > 0 ? range.maximum : null,
    step: range && range.step > 0 ? range.step : boardPrice,
  };
}

/** Opens a cell for the whole table, carrying the question's own prompt off the pack — the
 *  board only ever held its price. Refuses a cell that does not exist, one already played,
 *  and picking a second cell while one is still open. `pack` must be the same one the board
 *  was built from; who is allowed to ask is checked by the caller. */
export function pickQuestion(
  game: GameRecord,
  pack: Pack,
  cell: Cell,
  seatedSeats: number[],
  now = Date.now(),
): boolean {
  if (game.open !== null) return false;

  const boardQuestion = boardCellOf(game, cell);
  if (!boardQuestion || boardQuestion.played) return false;

  const question = packQuestionOf(game, pack, cell);
  if (!question) return false;

  game.open = {
    ...cell,
    kind: question.kind,
    prompt: question.prompt,
    ...(question.options ? { options: question.options } : {}),
    ...(question.kind === 'stake'
      ? {
          stake: {
            turn: biddingOrder(seatedSeats, game.pickerSeat),
            highBid: null,
            highBidder: null,
            ...stakeRange(question.stake, boardQuestion.price),
          },
        }
      : {}),
    ...(question.kind === 'forAll' ? { allAnswer: { pending: [...seatedSeats] } } : {}),
    ...(question.kind === 'stakeAll'
      ? { stakeAll: { pending: [...seatedSeats], stakes: {} } }
      : {}),
    shownAt: now,
    race: null,
    lockedOut: [],
    falseStarts: [],
    wrongLabels: [],
    thinkDeadline: null,
    pausedAt: null,
    answerDeadline: null,
    reveal: null,
  };
  return true;
}
