import type { AppealKind } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { appealTable } from '../appeals.ts';
import { appealChanges, appealOutcome, startAppeal, voteAppeal } from '../game/appeal.ts';
import { note, type RoomRecord, seatName } from '../room.ts';
import { changeVerdict } from '../scores.ts';
import { onRoomRemoved } from '../store.ts';
import { commit, nameOf, seatOf, senderOf } from './session.ts';

/** The vote's own clock, by room: it settles the appeal when its time is up. Never
 *  persisted — after a restart the host settles a vote left open, or the next vote does. */
const deadlines = new Map<string, ReturnType<typeof setTimeout>>();
onRoomRemoved((roomId) => {
  clearTimeout(deadlines.get(roomId));
  deadlines.delete(roomId);
});

/** Puts an accepted appeal's verdict changes through (D-87's own path: the scores, the
 *  statistics and the feed move together), or turns it down, and ends the vote. In a classic
 *  game a wrong answer made right takes the turn to pick, as a right answer does. */
function settle(room: RoomRecord, accepted: boolean): void {
  const open = room.game?.open ?? null;
  const appeal = open?.appeal;
  const table = appealTable(room);
  if (!room.game || !open || !appeal || !table) return;

  clearTimeout(deadlines.get(room.roomId));
  deadlines.delete(room.roomId);
  const who = seatName(room, appeal.by) ?? '';
  if (accepted) {
    for (const { line, outcome } of appealChanges(open, table.lines)) {
      changeVerdict(room, { entryId: line.entryId, outcome, multiplier: line.multiplier }, who);
    }
    if (appeal.kind === 'mine' && !room.game.turnTaking) room.game.pickerSeat = appeal.about;
  }
  const detail = {
    kind: 'appeal' as const,
    subject: seatName(room, appeal.about) ?? '',
    mine: appeal.kind === 'mine',
  };
  note(room, { kind: 'event', who, event: accepted ? 'appealAccepted' : 'appealRejected', detail });
  delete open.appeal;
}

/** Settles the vote once it has decided itself — a majority, everyone voted, or the time up:
 *  before the host moves on, too, in case its time ran out while nothing else happened. */
export function settleDecidedAppeal(room: RoomRecord): boolean {
  const open = room.game?.open ?? null;
  const outcome = open ? appealOutcome(open, Date.now()) : null;
  if (outcome === null) return false;
  settle(room, outcome === 'accepted');
  return true;
}

/** The seated player who sent this, with their room and its open question; null for anyone
 *  else, or with no question open. */
function seatedSender(socket: WebSocket) {
  const sender = senderOf(socket, 'player');
  const seat = sender ? seatOf(sender.room, sender.presence) : null;
  const open = sender?.room.game?.open ?? null;
  return sender && seat !== null && open ? { room: sender.room, seat, open } : null;
}

/** A seated player appeals a verdict on the question just shown (D-151). */
export function handleAppeal(socket: WebSocket, kind: AppealKind): void {
  const sender = seatedSender(socket);
  const table = sender ? appealTable(sender.room) : null;
  if (!sender || !table) return;
  const { room, seat, open } = sender;
  if (!startAppeal(open, table, { kind, by: seat, now: Date.now() })) return;

  const appeal = open.appeal;
  if (!appeal) return;
  note(room, {
    kind: 'event',
    who: seatName(room, seat) ?? '',
    event: 'appealStarted',
    detail: { kind: 'appeal', subject: seatName(room, appeal.about) ?? '', mine: kind === 'mine' },
  });
  // The fixed votes may already be a majority: then it is decided at once.
  if (!settleDecidedAppeal(room)) {
    const timer = setTimeout(() => {
      deadlines.delete(room.roomId);
      if (settleDecidedAppeal(room)) commit(room);
    }, appeal.deadline - Date.now());
    timer.unref?.();
    deadlines.set(room.roomId, timer);
  }
  commit(room);
}

/** A seated player asked to vote says whether the disputed answer was right. */
export function handleVoteAppeal(socket: WebSocket, right: boolean): void {
  const sender = seatedSender(socket);
  if (!sender || !voteAppeal(sender.open, { seat: sender.seat, right })) return;

  settleDecidedAppeal(sender.room);
  commit(sender.room);
}

/** The host ends the vote early, either way, when the table has already agreed. */
export function handleSettleAppeal(socket: WebSocket, accept: boolean): void {
  const sender = senderOf(socket, 'host');
  const open = sender?.room.game?.open ?? null;
  if (!sender || !open?.appeal) return;

  settle(sender.room, accept);
  commit(sender.room);
}

/** The host lets a seat appeal, or takes the right away (D-151). */
export function handleSetAppealRight(
  socket: WebSocket,
  right: { seat: number; allowed: boolean },
): void {
  const sender = senderOf(socket, 'host');
  if (!sender) return;

  const { room } = sender;
  const subject = seatName(room, right.seat);
  const barred = room.appealBarred ?? [];
  if (subject === null || barred.includes(right.seat) === !right.allowed) return;
  room.appealBarred = right.allowed
    ? barred.filter((seat) => seat !== right.seat)
    : [...barred, right.seat];
  note(room, {
    kind: 'event',
    who: nameOf(room, sender.presence),
    event: 'appealRightChanged',
    detail: { kind: 'appealRight', subject, allowed: right.allowed },
  });
  commit(room);
}
