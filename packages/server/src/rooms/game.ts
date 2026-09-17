import type { BoardRound, GameView, OpenQuestion } from '@svoyak/protocol';
import type { Pack } from '@svoyak/siq';

/** The game, held on the server as one actor per room. It is written into the room record
 *  and persisted the same way (`store.ts`), so it survives a restart exactly like the
 *  room around it — the client is never the one holding the truth. */
export interface GameRecord {
  rounds: BoardRound[];
  roundIndex: number;
  pickerSeat: number | null;
  open: OpenQuestion | null;
}

/** The board, as everyone at the table will see it: prices and which cells are still
 *  unplayed, never the questions themselves (those are read from the pack again, when a
 *  cell is picked — a later step). Nothing here is derived from who is sitting where. */
export function boardFrom(pack: Pack): BoardRound[] {
  return pack.rounds.map((round) => ({
    name: round.name,
    kind: round.kind,
    themes: round.themes.map((theme) => ({
      name: theme.name,
      questions: theme.questions.map((question) => ({ price: question.price, played: false })),
    })),
  }));
}

/** Whose turn it is when nobody has picked anything yet: the lowest-numbered occupied
 *  seat. Once a question can be answered, "whoever answered picks next" takes over — this
 *  rule only ever fires once, at the start of the game. */
function firstPicker(seatedSeats: number[]): number | null {
  return seatedSeats.length === 0 ? null : Math.min(...seatedSeats);
}

/** Builds the game the moment the host starts it. Called once; nothing here reruns for a
 *  room that is already playing. */
export function startGameRecord(pack: Pack, seatedSeats: number[]): GameRecord {
  return {
    rounds: boardFrom(pack),
    roundIndex: 0,
    pickerSeat: firstPicker(seatedSeats),
    open: null,
  };
}

export function gameViewOf(game: GameRecord): GameView {
  return {
    rounds: game.rounds,
    roundIndex: game.roundIndex,
    pickerSeat: game.pickerSeat,
    open: game.open,
  };
}

/** Opens a cell for the whole table, carrying the question's own prompt off the pack — the
 *  board only ever held its price. Refuses a cell that does not exist, one already played,
 *  and picking a second cell while one is still open. `pack` must be the same one the board
 *  was built from; who is allowed to ask is checked by the caller. */
export function pickQuestion(
  game: GameRecord,
  pack: Pack,
  cell: { themeIndex: number; questionIndex: number },
): boolean {
  if (game.open !== null) return false;

  const boardQuestion =
    game.rounds[game.roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
  if (!boardQuestion || boardQuestion.played) return false;

  const question =
    pack.rounds[game.roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
  if (!question) return false;

  game.open = { ...cell, prompt: question.prompt };
  return true;
}
