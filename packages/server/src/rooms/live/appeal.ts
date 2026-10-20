import type { AppealKind } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { appealTable } from '../appeals.ts';
import { appealChanges, appealOutcome, startAppeal, voteAppeal } from '../game/appeal.ts';
import { note, type RoomRecord, seatName } from '../room.ts';
import { changeVerdict } from '../scores.ts';
import { commit, nameOf, seatOf, senderOf } from './session.ts';

/** The vote's own clock, by room: it settles the appeal when its time is up. Never
 *  persisted — after a restart the host settles a vote left open, or the next vote does. */
const deadlines = new Map<string, ReturnType<typeof setTimeout>>();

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

/** Settles the vote once it has decided itself — a majority, everyone voted, or the time up. */
function settleIfDecided(room: RoomRecord): boolean {
  const open = room.game?.open ?? null;
  const outcome = open ? appealOutcome(open, Date.now()) : null;
  if (outcome === null) return false;
  settle(room, outcome === 'accepted');
  return true;
}

/** A seated player appeals a verdict on the question just shown (D-151). */
export function handleAppeal(socket: WebSocket, kind: AppealKind): void {
  const sender = senderOf(socket, 'player');
  const room = sender?.room;
  const seat = sender ? seatOf(sender.room, sender.presence) : null;
  const open = room?.game?.open ?? null;
  const table = room ? appealTable(room) : null;
  if (!room || seat === null || !open || !table) return;
  if (!startAppeal(open, table, { kind, by: seat, now: Date.now() })) return;

  const appeal = open.appeal;
  if (!appeal) return;
  note(room, {
    kind: 'event',
    who: seatName(room, seat) ?? '',
    event: 'appealStarted',
    detail: { kind: 'appeal', subject: seatName(room, appeal.about) ?? '', mine: kind === 'mine' },
  });
  // Nobody left to ask — two players, say: the fixed votes decide it at once.
  if (!settleIfDecided(room)) {
    const timer = setTimeout(() => {
      deadlines.delete(room.roomId);
      if (settleIfDecided(room)) commit(room);
    }, appeal.deadline - Date.now());
    timer.unref?.();
    deadlines.set(room.roomId, timer);
  }
  commit(room);
}

/** A seated player asked to vote says whether the disputed answer was right. */
export function handleVoteAppeal(socket: WebSocket, right: boolean): void {
  const sender = senderOf(socket, 'player');
  const room = sender?.room;
  const seat = sender ? seatOf(sender.room, sender.presence) : null;
  const open = room?.game?.open ?? null;
  if (!room || seat === null || !open) return;
  if (!voteAppeal(open, { seat, right })) return;

  settleIfDecided(room);
  commit(room);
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

/** An appeal whose time ran out while nothing else happened is settled before the host
 *  moves on. */
export function settleExpiredAppeal(room: RoomRecord): void {
  settleIfDecided(room);
}
