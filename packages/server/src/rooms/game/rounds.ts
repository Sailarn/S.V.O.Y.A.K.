import type { BoardRound } from '@svoyak/protocol';
import type { GameRecord } from './record.ts';

function roundFinished(round: BoardRound | undefined): boolean {
  return (round?.themes ?? []).every((theme) =>
    theme.questions.every((question) => question.played),
  );
}

/** The whole game is over once its last round has nothing left to play — the final round
 *  is not a special case here, just the one that happens to end the game (D-49's cheapest
 *  way: played exactly like any other round). Nothing new is tracked for this: the same
 *  `played` flags that already decide whether to advance a round say this too. */
export function gameEnded(game: GameRecord): boolean {
  return game.roundIndex === game.rounds.length - 1 && roundFinished(game.rounds[game.roundIndex]);
}

/** The host moves on from a decided question back to the board (D-30 — nothing advances by
 *  itself, "next question" and "next round" alike). Refuses while the question is still
 *  live: judging comes first. An emptied round moves straight to the next one — its own
 *  themes are simply whatever the board now shows, nothing more to announce. The last
 *  round emptying is the end of the game (`gameEnded`); the board is left emptied. */
export function closeQuestion(game: GameRecord): boolean {
  if (!game.open?.reveal) return false;

  game.open = null;
  if (roundFinished(game.rounds[game.roundIndex]) && game.roundIndex + 1 < game.rounds.length) {
    game.roundIndex += 1;
  }
  return true;
}

/** The host moves the board to another round — forward to skip, back to undo a jump made
 *  by mistake, the final included. Each round keeps its board exactly as it was left, so
 *  going back and forth loses nothing. Only from the board: with a question open, the host
 *  finishes it first ("Далі"), so nothing half-played is ever left behind. Refuses a round
 *  the pack does not have, or the one already on the board. */
export function jumpToRound(game: GameRecord, roundIndex: number): boolean {
  if (game.open !== null) return false;
  if (roundIndex < 0 || roundIndex >= game.rounds.length || roundIndex === game.roundIndex) {
    return false;
  }
  game.roundIndex = roundIndex;
  game.show = null;
  return true;
}
