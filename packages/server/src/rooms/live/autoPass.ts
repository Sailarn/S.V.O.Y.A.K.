import { questionClocks } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { lockOnReturn, passDueAt } from '../game/awayRule.ts';
import { mayPass, passForAway } from '../game/race.ts';
import { liveQuestion } from '../game/record.ts';
import { giveUpQuestion } from '../game/verdict.ts';
import { type Member, type RoomRecord, takenSeats } from '../room.ts';
import { onRoomRemoved } from '../store.ts';
import { commit, packOf, senderOf } from './session.ts';

// The away rule (D-222): a seated player whose phone has dropped or shows another app, while
// a question waits on them. Gone for less than the grace counts for nothing. Gone longer and
// back before halfway through the think time: their buzzer is held as a false start holds it.
// Still gone at halfway: they pass on the question for good — the table doesn't wait on a
// seat nobody is at.

/** How long a player may be gone before it counts: a glance at another app and straight back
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

/** One pending pass per gone player, keyed by room and token, with when it is due. */
const passTimers = new Map<string, { timer: NodeJS.Timeout; due: number }>();
/** Since when each player was last seen gone, to tell on their return how long it was. */
const lastGone = new Map<string, number>();
onRoomRemoved((roomId) => {
  for (const [key, pending] of passTimers) {
    if (!key.startsWith(`${roomId}:`)) continue;
    clearTimeout(pending.timer);
    passTimers.delete(key);
  }
  for (const key of lastGone.keys()) if (key.startsWith(`${roomId}:`)) lastGone.delete(key);
});

/** The open question a seat is still in, if the away rule applies to it now: a running,
 *  unpaused game, a live question that is not a module's, and a seat that may still pass. */
function questionFor(room: RoomRecord, member: Member) {
  const game = room.game;
  if (!game || game.pausedSince != null || room.endedAt !== null) return null;
  const open = liveQuestion(game);
  if (!open || open.module || member.seat === null) return null;
  return mayPass(open, member.seat) ? { open, seat: member.seat } : null;
}

async function passForGone(room: RoomRecord, token: string): Promise<void> {
  const member = room.members.find((entry) => entry.token === token);
  const question = member && goneSince(member) !== null ? questionFor(room, member) : null;
  const game = room.game;
  if (!question || !game) return;
  if (passForAway(game, question.seat, [...takenSeats(room)]) === 'nobodyLeft') {
    const pack = await packOf(room);
    if (pack && room.game) giveUpQuestion(room.game, pack);
  }
  commit(room);
}

function cancelPass(key: string): void {
  clearTimeout(passTimers.get(key)?.timer);
  passTimers.delete(key);
}

/** Sets this gone player's pass for when it falls due, or moves it if that has changed. */
function schedulePass(room: RoomRecord, member: Member, since: number): void {
  const key = `${room.roomId}:${member.token}`;
  const question = questionFor(room, member);
  const thinkMs = question ? questionClocks(question.open, room.rules).thinkSeconds * 1000 : 0;
  const due = question
    ? passDueAt(question.open, thinkMs, { since, graceMs: passGraceMs() })
    : null;
  if (due !== null && passTimers.get(key)?.due === due) return;
  cancelPass(key);
  if (due === null) return;
  const timer = setTimeout(
    () => {
      passTimers.delete(key);
      void passForGone(room, member.token);
    },
    Math.max(0, due - Date.now()),
  );
  timer.unref();
  passTimers.set(key, { timer, due });
}

/** A player back after being gone the whole grace, on a question they are still in: their
 *  buzzer held for the false-start seconds from now. */
function lockIfLongGone(room: RoomRecord, member: Member, since: number): void {
  const now = Date.now();
  const question = questionFor(room, member);
  if (!question || now - since < passGraceMs()) return;
  lockOnReturn(question.open, question.seat, { ms: room.rules.falseStartSeconds * 1000, now });
}

/** Keeps every seated player's away rule in step with the room: a pass set for each one gone,
 *  moved or dropped as the question's clock and their presence change, and a lock for each
 *  one back. Called with every change to the room, a return included, so a question that
 *  opens with somebody already gone is covered too. */
export function syncAutoPass(room: RoomRecord): void {
  for (const member of room.members) {
    const key = `${room.roomId}:${member.token}`;
    const since = goneSince(member);
    if (since !== null) {
      lastGone.set(key, since);
      schedulePass(room, member, since);
      continue;
    }
    cancelPass(key);
    const wasGoneSince = lastGone.get(key);
    lastGone.delete(key);
    if (wasGoneSince !== undefined) lockIfLongGone(room, member, wasGoneSince);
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
