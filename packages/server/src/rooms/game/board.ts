import { boardCellOf, type Cell, type GameRecord } from './record.ts';

/** The host edits the current round's board (D-62): takes a cell off it, or puts a played
 *  one back to be played again. No score moves — fixing a score is its own tool. Only from
 *  the board, never with a question open, and never in a final, whose themes are struck
 *  instead (D-235). Refuses a cell that does not exist or is already
 *  the way asked. */
export function setCellPlayed(game: GameRecord, cell: Cell, played: boolean): boolean {
  if (game.open !== null || game.rounds[game.roundIndex]?.kind === 'final') return false;
  const boardQuestion = boardCellOf(game, cell);
  if (!boardQuestion || boardQuestion.played === played) return false;

  boardQuestion.played = played;
  return true;
}
