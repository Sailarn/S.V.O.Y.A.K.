import { note, type RoomRecord, seatName } from './room.ts';

/** Moves points for a seat. Scores live on the room, not the game (D-38) — the board only
 *  ever needs to know a cell's price, never who holds what. */
export function addScore(room: RoomRecord, seat: number, delta: number): void {
  room.scores[seat] = (room.scores[seat] ?? 0) + delta;
}

/** The host types a seat's score over (D-63), at any moment, and the feed says so — from
 *  what, to what, and who changed it. Refuses a seat nobody has ever held, and a score that
 *  would not change. */
export function correctScore(
  room: RoomRecord,
  change: { seat: number; score: number },
  hostName: string,
): boolean {
  const subject = seatName(room, change.seat);
  const from = room.scores[change.seat] ?? 0;
  if (subject === null || from === change.score) return false;

  room.scores[change.seat] = change.score;
  note(room, {
    kind: 'event',
    who: hostName,
    event: 'scoreChanged',
    detail: { kind: 'score', subject, from, to: change.score },
  });
  return true;
}

/** A verdict moves the answerer's score, and the feed records it with everything the
 *  table may want to check afterwards: the score before, the change, and which question it
 *  was (D-66). Recorded even when nothing moves — a no-risk miss is still a verdict. */
export function scoreVerdict(
  room: RoomRecord,
  verdict: {
    seat: number;
    correct: boolean;
    delta: number;
    multiplier: number;
    theme: string;
    price: number;
  },
): void {
  const before = room.scores[verdict.seat] ?? 0;
  const subject = seatName(room, verdict.seat) ?? '';
  if (verdict.delta !== 0) addScore(room, verdict.seat, verdict.delta);
  note(room, {
    kind: 'event',
    who: subject,
    event: 'verdict',
    detail: {
      kind: 'verdict',
      subject,
      outcome: verdict.correct ? 'right' : 'wrong',
      before,
      delta: verdict.delta,
      multiplier: verdict.multiplier,
      theme: verdict.theme,
      price: verdict.price,
    },
  });
}
