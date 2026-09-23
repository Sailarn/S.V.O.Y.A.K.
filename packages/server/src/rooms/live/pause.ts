import type { WebSocket } from 'ws';
import { pauseGame, resumeGame } from '../game/pause.ts';
import { note, type RoomRecord } from '../room.ts';
import { commit, nameOf, senderOf } from './session.ts';
import { scheduleShow } from './show.ts';

/** The host pauses the game, or lets it run again, and the feed says which. */
export function handlePause(socket: WebSocket, paused: boolean): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game) return;

  const changed = paused ? pauseGame(game) : resumeGame(game);
  if (!changed) return;

  const who = nameOf(sender.room, sender.presence);
  note(sender.room, { kind: 'event', who, event: paused ? 'paused' : 'resumed' });
  commit(sender.room);
  // The show's own clock stops with everyone else's, and runs on from where it was.
  scheduleShow(sender.room);
}

/** A seated player dropping off or walking out mid-game pauses it for everyone when the
 *  room plays with the automatic pause (D-76), so
 *  nobody's clock — the picker's included — runs on without them; the feed says who. The
 *  host resumes it when they choose. The caller commits. */
export function pauseForMissingPlayer(room: RoomRecord, name: string): void {
  const game = room.game;
  if (!game || !room.rules.autoPause || room.endedAt !== null || !pauseGame(game)) return;
  game.pausedFor = name;
  note(room, { kind: 'event', who: name, event: 'autoPaused' });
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
  'submit_answer',
  'strike_theme',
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
