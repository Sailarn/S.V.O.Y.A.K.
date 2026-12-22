import type { GameView } from '@svoyak/protocol';

/** The seat to mark as picking: the picker while the board waits on them, nobody while a
 *  card of the show is up (a round's results, the next round's announcement), since nobody
 *  picks then. */
export function pickingSeat(
  game: Pick<GameView, 'pickerSeat' | 'show'> | null | undefined,
): number | null {
  if (!game || game.show) return null;
  return game.pickerSeat;
}
