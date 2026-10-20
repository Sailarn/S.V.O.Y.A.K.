import type { BoardRound, FeedDetail } from '@svoyak/protocol';
import type { GameRecord } from './record.ts';

function finished(round: BoardRound | undefined): boolean {
  return (round?.themes ?? []).every((theme) =>
    theme.questions.every((question) => question.played),
  );
}

/** The whole game is over once its last round has nothing left to play — the final round
 *  is not a special case here, just the one that happens to end the game (D-49's cheapest
 *  way: played exactly like any other round). Nothing new is tracked for this: the same
 *  `played` flags that already decide whether to advance a round say this too. */
export function gameEnded(game: GameRecord): boolean {
  return game.roundIndex === game.rounds.length - 1 && roundFinished(game);
}

/** The round on the board has nothing left to play. */
export function roundFinished(game: GameRecord): boolean {
  return finished(game.rounds[game.roundIndex]);
}

/** The round now on the board, as the feed names it: counted from 1, with its pack name. */
export function roundDetail(game: GameRecord): FeedDetail {
  return {
    kind: 'round',
    number: game.roundIndex + 1,
    name: game.rounds[game.roundIndex]?.name ?? '',
  };
}

/** The host moves on from a decided question back to the board (D-30 — nothing advances by
 *  itself, "next question" and "next round" alike). Refuses while the question is still
 *  live: judging comes first. An emptied round is the caller's to end (`roundFinished`):
 *  its results come up, or, for the last round, the end of the game (`gameEnded`). */
export function closeQuestion(game: GameRecord, seatedSeats: number[] = []): boolean {
  // An appeal's vote holds the game at the shown answer until it is settled (D-151).
  if (!game.open?.reveal || game.open.appeal) return false;

  game.open = null;
  if (game.turnTaking) game.pickerSeat = nextInTurn(seatedSeats, game.pickerSeat);
  return true;
}

/** The seat after this one, going round the table in seat order (D-152). */
export function nextInTurn(seatedSeats: number[], seat: number | null): number | null {
  const order = [...seatedSeats].sort((left, right) => left - right);
  if (order.length === 0) return seat;
  const after = order.find((candidate) => seat !== null && candidate > seat);
  return after ?? order[0] ?? null;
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
