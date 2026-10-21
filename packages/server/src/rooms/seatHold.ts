import { forget } from './members.ts';
import type { RoomRecord } from './room.ts';

/** How long a place is held for someone who dropped (D-107): long enough to restart a phone
 *  or switch networks, short enough that a seat lost for good comes back to the table.
 *  `SVOYAK_SEAT_HOLD_SECONDS` sets it for a server. */
const DEFAULT_SEAT_HOLD_SECONDS = 180;

export function seatHoldMs(): number {
  const seconds = Number(process.env.SVOYAK_SEAT_HOLD_SECONDS ?? DEFAULT_SEAT_HOLD_SECONDS);
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds : DEFAULT_SEAT_HOLD_SECONDS) * 1000;
}

/** Frees every place held past its time (D-107): a seat's score and bound name stay with the
 *  seat, for whoever sits in it next — its owner coming back, most likely. Says whether
 *  anything was freed. */
export function releaseAway(room: RoomRecord, now: number): boolean {
  const hold = seatHoldMs();
  const gone = room.members.filter(
    (member) =>
      !member.connected && member.awaySince !== undefined && now - member.awaySince >= hold,
  );
  for (const member of gone) forget(room, member.token, 'seatReleased');
  return gone.length > 0;
}

/** When the first away seat of a full room is freed, on the server's clock — null when no
 *  seat is away. */
export function seatFreesAt(room: RoomRecord): number | null {
  const away = room.members
    .filter((member) => member.seat !== null && !member.connected && member.awaySince !== undefined)
    .map((member) => (member.awaySince ?? 0) + seatHoldMs());
  return away.length > 0 ? Math.min(...away) : null;
}
