import type { WebSocket } from 'ws';
import { pauseGame, resumeGame } from '../game/pause.ts';
import { note } from '../room.ts';
import { commit, senderOf } from './session.ts';

/** The host pauses the game, or lets it run again, and the feed says which. */
export function handlePause(socket: WebSocket, paused: boolean): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game) return;

  const changed = paused ? pauseGame(game) : resumeGame(game);
  if (!changed) return;

  const host = sender.room.members.find((member) => member.token === sender.presence.token);
  note(sender.room, { kind: 'event', who: host?.name ?? '', event: paused ? 'paused' : 'resumed' });
  commit(sender.room);
}

/** What a player may do only while the game runs. The host acting for them is never
 *  held back — a pause freezes the players, not the person running the game. */
const PLAYER_MOVES: ReadonlySet<string> = new Set([
  'pick',
  'choose_answerer',
  'choose_price',
  'bid',
  'pass_bid',
  'set_stake',
  'buzz',
  'select_answer',
]);

/** Whether this move is one the pause holds back: a player's own move, sent while the
 *  host has the game paused. */
export function isFrozenMove(socket: WebSocket, move: string): boolean {
  if (!PLAYER_MOVES.has(move)) return false;
  const sender = senderOf(socket);
  return (
    sender !== null && sender.presence.role !== 'host' && sender.room.game?.pausedSince != null
  );
}
