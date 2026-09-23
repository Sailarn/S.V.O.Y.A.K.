import type { BoardRound } from '@svoyak/protocol';

/** How much of a round has been played, cell by cell. */
export function roundProgress(round: BoardRound): { played: number; total: number } {
  const cells = round.themes.flatMap((theme) => theme.questions);
  return { played: cells.filter((cell) => cell.played).length, total: cells.length };
}
