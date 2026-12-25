import type { WebSocket } from 'ws';
import { isPaused } from '../../control/service.ts';
import { pauseGame, resumeGame } from '../game/pause.ts';
import { PauseCause } from '../game/pauseTotals.ts';
import { type Member, note, type RoomRecord } from '../room.ts';
import { onRoomRemoved } from '../store.ts';
import { commit, nameOf, senderOf } from './session.ts';
import { scheduleShow } from './show.ts';

/** The host pauses the game, or lets it run again, and the feed says which. */
export function handlePause(socket: WebSocket, paused: boolean): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game) return;
  // While the whole server is paused (D-169), only its owner lets the games run again.
  if (!paused && isPaused()) return;

  const changed = paused ? pauseGame(game) : resumeGame(game);
  if (!changed) return;
  if (!paused) waitForAbsent(sender.room);

  const who = nameOf(sender.room, sender.presence);
  note(sender.room, { kind: 'event', who, event: paused ? 'paused' : 'resumed' });
  commit(sender.room);
  // The show's own clock stops with everyone else's, and runs on from where it was.
  scheduleShow(sender.room);
}

/** Whether this person going pauses the game (D-76): the host always — nobody is left to
 *  run it — and a seated player when the room plays with the automatic pause; a watcher
 *  never. */
function pausesWhenGone(room: RoomRecord, member: Member): boolean {
  if (member.role === 'host') return true;
  return member.seat !== null && room.rules.autoPause;
}

/** Somebody dropping off or walking out mid-game pauses it for everyone when their going
 *  should (`pausesWhenGone`), so nobody's clock — the picker's included — runs on without
 *  them; the feed and the pause screen say who. The host resumes it when they choose. The
 *  caller commits. */
export function pauseForMissing(room: RoomRecord, member: Member): void {
  const game = room.game;
  if (!game || room.endedAt !== null || !pausesWhenGone(room, member)) return;
  if (!pauseGame(game, Date.now(), PauseCause.auto)) return;
  game.pausedFor = member.name;
  note(room, { kind: 'event', who: member.name, event: 'autoPaused' });
}

/** How long a dropped person has to come back before the game pauses for them (D-102):
 *  long enough for a quick look at another app, short enough that a real drop still stops
 *  the clocks, the picker's included (D-234). `SVOYAK_AWAY_GRACE_SECONDS` sets it for a
 *  server. */
const DEFAULT_AWAY_GRACE_SECONDS = 30;

function awayGraceMs(): number {
  const seconds = Number(process.env.SVOYAK_AWAY_GRACE_SECONDS ?? DEFAULT_AWAY_GRACE_SECONDS);
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds : DEFAULT_AWAY_GRACE_SECONDS) * 1000;
}

/** One pending pause per dropped person, keyed by room and token. Never persisted: a restart
 *  pauses the game, and running it on starts the count for whoever is still gone. */
const awayTimers = new Map<string, NodeJS.Timeout>();
onRoomRemoved((roomId) => {
  for (const [key, timer] of awayTimers) {
    if (!key.startsWith(`${roomId}:`)) continue;
    clearTimeout(timer);
    awayTimers.delete(key);
  }
});

/** Somebody's connection dropped (D-102): the game pauses for them only if they are still
 *  gone once the grace is up — a player glancing at another app and coming straight back
 *  never stops the table. A second drop starts the grace over. */
export function pauseIfStillAway(room: RoomRecord, token: string): void {
  const key = `${room.roomId}:${token}`;
  clearTimeout(awayTimers.get(key));
  const timer = setTimeout(() => {
    awayTimers.delete(key);
    const member = room.members.find((entry) => entry.token === token);
    if (!member || member.connected) return;
    const running = room.game?.pausedSince == null;
    pauseForMissing(room, member);
    if (!running || room.game?.pausedSince == null) return;
    member.pausedForAway = true;
    commit(room);
  }, awayGraceMs());
  timer.unref();
  awayTimers.set(key, timer);
}

/** The game runs on with somebody still gone: whoever dropped while it stood still gets the
 *  same grace from now, and pauses it like anybody else (D-234). Not somebody it has already
 *  paused for — the host chose to play on without them. */
function waitForAbsent(room: RoomRecord): void {
  for (const member of room.members) {
    if (!member.connected && !member.pausedForAway) pauseIfStillAway(room, member.token);
  }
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
  'pass_question',
  'select_answer',
  'point_answer',
  'submit_answer',
  'strike_theme',
]);

/** The host's own «Далі» in all its forms (D-84): a pause means the game stands still, so
 *  nothing moves it on — not the host either — until it resumes. Judging, the tools and
 *  resuming stay the host's. */
const HOST_FLOW_MOVES: ReadonlySet<string> = new Set([
  'show_question',
  'next_step',
  'arm_buzzers',
  'give_up',
  'end_writing',
  'skip_waiting',
  'continue',
  'advance_show',
  'control_media',
]);

/** Everything that moves a module on, from anyone (D-184): a pause stands the module still
 *  whole — the players' presses and taps, the host's verdict in it, ending it and accepting its
 *  result — until the game runs again. What its brain sends is held in `handleModuleOut`. */
const MODULE_MOVES: ReadonlySet<string> = new Set([
  'module_use',
  'module_press',
  'module_input',
  'module_end',
  'module_settle',
]);

/** Whether this move is one the pause holds back: a player's own move, the host moving the
 *  game on, or any move in a module, sent while the game is paused. */
export function isFrozenMove(socket: WebSocket, move: string): boolean {
  const everyones = HOST_FLOW_MOVES.has(move) || MODULE_MOVES.has(move);
  if (!everyones && !PLAYER_MOVES.has(move)) return false;
  const sender = senderOf(socket);
  if (sender?.room.game?.pausedSince == null) return false;
  return everyones || sender.presence.role !== 'host';
}
