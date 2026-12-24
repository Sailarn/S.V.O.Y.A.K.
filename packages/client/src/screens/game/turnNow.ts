import type { OpenQuestion, RoomView } from '@svoyak/protocol';
import { SECRET_KINDS } from '@svoyak/siq';

/** What the table can be waiting on one player to do. */
export type TurnAction = 'pick' | 'give' | 'giveOrKeep' | 'price' | 'bid' | 'strike';

/** Whose turn it is and to do what: one seat, or the several tied for a strike that the
 *  host settles. */
export interface Turn {
  action: TurnAction;
  seats: number[];
}

type Table = Pick<RoomView, 'phase' | 'game'>;

function turnOf(action: TurnAction, seat: number | null | undefined): Turn | null {
  return seat == null ? null : { action, seats: [seat] };
}

/** The steps that lead into a special question, each somebody's turn. */
function turnInQuestion(open: OpenQuestion, pickerSeat: number | null): Turn | null {
  if (open.announcing || open.reveal !== null) return null;
  if (open.race === null) {
    if (SECRET_KINDS.includes(open.kind)) {
      return turnOf(open.secretKeepable ? 'giveOrKeep' : 'give', pickerSeat);
    }
    return turnOf('bid', open.stake?.turn[0]);
  }
  return open.secretPrice?.chosen === null ? turnOf('price', open.race.winnerSeat) : null;
}

/** Whose turn it is right now, for the line over the stage: nobody's while a question is
 *  played for, while the show runs, and once the game is over. */
export function turnNow({ phase, game }: Table): Turn | null {
  if (!game || game.show || phase === 'ended') return null;
  if (game.open) return turnInQuestion(game.open, game.pickerSeat);
  if (game.rounds[game.roundIndex]?.kind !== 'final') return turnOf('pick', game.pickerSeat);
  const strikers = game.final?.strikers ?? [];
  return strikers.length > 0 ? { action: 'strike', seats: strikers } : null;
}

/** The seats to mark: whose turn it is, and through a question nobody has a turn in, whoever
 *  picked it. */
export function markedTurn(table: Table): Turn | null {
  const { game, phase } = table;
  const picked =
    phase !== 'ended' && game?.open && game.rounds[game.roundIndex]?.kind !== 'final'
      ? turnOf('pick', game.pickerSeat)
      : null;
  return turnNow(table) ?? picked;
}
