import type { WebSocket } from 'ws';
import { backFromAway, mayPass, passForAway } from '../game/race.ts';
import { liveQuestion } from '../game/record.ts';
import { giveUpQuestion } from '../game/verdict.ts';
import { type Member, type RoomRecord, takenSeats } from '../room.ts';
import { onRoomRemoved } from '../store.ts';
import { commit, packOf, senderOf } from './session.ts';

// A player who isn't in the game passes (D-195, D-201): while it runs, a seated player whose
// phone has dropped or shows another app passes on the open question once they have been gone
// a moment — the table doesn't wait on a seat nobody is at. Only for now: back while the
// question is still open, they may buzz again once a false start's lock has run.

/** How long a player may be gone before they pass: a glance at another app and straight back
 *  costs nothing. `SVOYAK_PASS_GRACE_SECONDS` sets it for a server. */
const DEFAULT_PASS_GRACE_SECONDS = 5;

function passGraceMs(): number {
  const seconds = Number(process.env.SVOYAK_PASS_GRACE_SECONDS ?? DEFAULT_PASS_GRACE_SECONDS);
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds : DEFAULT_PASS_GRACE_SECONDS) * 1000;
}

/** Since when a member is out of the game: dropped, or connected with the app hidden. */
function goneSince(member: Member): number | null {
  if (!member.connected) return member.awaySince ?? null;
  return member.hiddenSince ?? null;
}

/** One pending pass per gone player, keyed by room and token. */
const passTimers = new Map<string, NodeJS.Timeout>();
onRoomRemoved((roomId) => {
  for (const [key, timer] of passTimers) {
    if (!key.startsWith(`${roomId}:`)) continue;
    clearTimeout(timer);
    passTimers.delete(key);
  }
});

/** The seat a gone player would pass for now, or null: a running game, a question that is
 *  live and raced for, not a module's, and a seat that may still pass on it. */
function seatToPass(room: RoomRecord, member: Member): number | null {
  const game = room.game;
  if (!game || game.pausedSince != null || room.endedAt !== null) return null;
  const open = liveQuestion(game);
  if (!open || open.module || member.seat === null || goneSince(member) === null) return null;
  return mayPass(open, member.seat) ? member.seat : null;
}

async function passForGone(room: RoomRecord, token: string): Promise<void> {
  const member = room.members.find((entry) => entry.token === token);
  const seat = member ? seatToPass(room, member) : null;
  const game = room.game;
  if (seat === null || !game) return;
  if (passForAway(game, seat, [...takenSeats(room)]) === 'nobodyLeft') {
    const pack = await packOf(room);
    if (pack && room.game) giveUpQuestion(room.game, pack);
  }
  commit(room);
}

/** Lifts the away pass of every seated player who is back while the question is still open,
 *  holding their button as a false start would. */
function liftForReturned(room: RoomRecord): void {
  const open = room.game ? liveQuestion(room.game) : null;
  if (!open?.awayPassed?.length) return;
  const lock = { ms: room.rules.falseStartSeconds * 1000, now: Date.now() };
  for (const member of room.members) {
    if (member.seat !== null && goneSince(member) === null) backFromAway(open, member.seat, lock);
  }
}

/** Sets a pass going for every seated player who is gone while a question waits on them, at
 *  the end of their grace; drops the ones no longer needed, and lifts the pass of anyone back.
 *  Called with every change to the room, so a question that opens with somebody already gone
 *  is covered too. */
export function syncAutoPass(room: RoomRecord): void {
  liftForReturned(room);
  for (const member of room.members) {
    const key = `${room.roomId}:${member.token}`;
    const since = goneSince(member);
    if (seatToPass(room, member) === null || since === null) {
      clearTimeout(passTimers.get(key));
      passTimers.delete(key);
      continue;
    }
    if (passTimers.has(key)) continue;
    const timer = setTimeout(
      () => {
        passTimers.delete(key);
        void passForGone(room, member.token);
      },
      Math.max(0, since + passGraceMs() - Date.now()),
    );
    timer.unref();
    passTimers.set(key, timer);
  }
}

/** A player's app went to the background or came back (D-195). */
export function handlePresence(socket: WebSocket, hidden: boolean): void {
  const sender = senderOf(socket, 'player');
  const member = sender?.room.members.find((entry) => entry.token === sender.presence.token);
  if (!sender || !member) return;
  if (hidden === (member.hiddenSince !== undefined)) return;
  if (hidden) member.hiddenSince = Date.now();
  else delete member.hiddenSince;
  commit(sender.room);
}
