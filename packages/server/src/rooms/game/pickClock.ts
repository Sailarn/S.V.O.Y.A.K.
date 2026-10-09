import { isCellLocked, PICK_SECONDS } from '@svoyak/protocol';
import type { Cell, GameRecord } from './record.ts';

/** Whether the board is waiting on the picker: no question open, no show on, somebody's
 *  turn, and a round played by picking (a final is played by striking). */
export function awaitsPick(game: GameRecord): boolean {
  return (
    game.open === null &&
    game.show === null &&
    game.pickerSeat !== null &&
    game.rounds[game.roundIndex]?.kind !== 'final'
  );
}

/** Starts the picker's clock the moment the board starts waiting on them, and clears it
 *  once it stops — a pick, a show, the game ending (`waiting` false). A clock already
 *  running is left as it is. */
export function syncPickDeadline(game: GameRecord, waiting: boolean, now = Date.now()): void {
  if (!waiting) {
    game.pickDeadline = null;
    return;
  }
  game.pickDeadline ??= now + PICK_SECONDS * 1000;
}

/** Any cell of the round on the board that can be picked now, at random — unplayed, and
 *  not waiting its turn (D-128); null when none is left. */
export function randomUnplayedCell(game: GameRecord, random = Math.random): Cell | null {
  const cells = (game.rounds[game.roundIndex]?.themes ?? []).flatMap((theme, themeIndex) =>
    theme.questions.flatMap((question, questionIndex) =>
      question.played || isCellLocked(theme, questionIndex) ? [] : [{ themeIndex, questionIndex }],
    ),
  );
  return cells[Math.floor(random() * cells.length)] ?? null;
}

/** The host gives the turn to pick to another seated player (D-77). A clock already running
 *  starts again, the whole minute theirs. Refuses a seat nobody sits in, or the picker's own. */
export function setPicker(game: GameRecord, seat: number, seatedSeats: number[]): boolean {
  if (!seatedSeats.includes(seat) || game.pickerSeat === seat) return false;
  game.pickerSeat = seat;
  game.pickDeadline = null;
  return true;
}
