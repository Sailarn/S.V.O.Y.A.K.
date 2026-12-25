import type { RoomView } from '@svoyak/protocol';
import type { ToolId } from '@/screens/game/tools/hostTools';

/** What a tool's row says right now, as translation keys: its title and hint, the position
 *  of its switch when it is one, and — when it cannot be used at this moment — why not. */
export interface ToolState {
  titleKey: string;
  hintKey: string;
  switchedOn?: boolean;
  unavailableKey?: string;
}

type ToolRoom = Pick<RoomView, 'phase' | 'game' | 'rules'>;

/** Why a game tool cannot be used right now, if it cannot. */
function gameToolBlocker(id: ToolId, room: ToolRoom): string | undefined {
  if (!room.game) return 'tools.unavailable.notStarted';
  if (room.phase === 'ended') return 'tools.unavailable.ended';
  // A score can be corrected, and the turn to pick given away, at any moment.
  if (id === 'scores' || id === 'picker') return undefined;
  // A final's themes are struck, by the players or the host for them, never edited.
  if (id === 'board' && room.game.rounds[room.game.roundIndex]?.kind === 'final') {
    return 'tools.unavailable.final';
  }
  // Only from the board: a question half-played is finished first, with «Далі».
  if (room.game.open !== null) return 'tools.unavailable.questionOpen';
  return undefined;
}

const GAME_TOOLS: ReadonlySet<ToolId> = new Set(['round', 'picker', 'board', 'scores']);

export function toolState(id: ToolId, room: ToolRoom): ToolState {
  const state: ToolState = {
    titleKey: `tools.items.${id}.title`,
    hintKey: `tools.items.${id}.hint`,
  };
  if (id === 'mediaSound') state.switchedOn = room.rules.watchersOnlySound;
  if (id === 'autoPause') state.switchedOn = room.rules.autoPause;

  // People can be put in their seats any time before the end, the lobby included.
  const seatsBlocker =
    id === 'seats' && room.phase === 'ended' ? 'tools.unavailable.ended' : undefined;
  // Nothing to start over before the game has begun.
  const restartBlocker =
    id === 'restart' && !room.game ? 'tools.unavailable.notStarted' : undefined;
  const blocker = GAME_TOOLS.has(id) ? gameToolBlocker(id, room) : (seatsBlocker ?? restartBlocker);
  if (blocker) state.unavailableKey = blocker;
  return state;
}
