import type { RoomRecord } from '../rooms/room.ts';

/** A judged tap on a picture-point question, as the log keeps it: where it landed, where the
 *  right spot was, and how far off it was in the tolerance's own measure — a fraction of the
 *  picture's height. */
export interface TapNote {
  round: number;
  theme: number;
  question: number;
  seat: number;
  x: number;
  y: number;
  right: boolean;
  off: number | null;
  tolerance: number;
}

const rounded = (value: number) => Math.round(value * 10_000) / 10_000;

/** The open question's judged taps not written down yet; `seen` remembers the rest. */
export function newTaps(room: RoomRecord, seen: Set<string>): TapNote[] {
  const game = room.game;
  const open = game?.open;
  if (!game || !open?.point) return [];
  const spot = open.hostAnswer?.spot;
  const notes: TapNote[] = [];
  for (const tap of open.point.taps) {
    const key = `${game.roundIndex}:${open.themeIndex}:${open.questionIndex}:${tap.seat}:${tap.x}:${tap.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push({
      round: game.roundIndex + 1,
      theme: open.themeIndex,
      question: open.questionIndex,
      seat: tap.seat,
      x: rounded(tap.x),
      y: rounded(tap.y),
      right: tap.right,
      off: spot ? rounded(Math.hypot((tap.x - spot.x) * spot.ratio, tap.y - spot.y)) : null,
      tolerance: open.point.tolerance,
    });
  }
  return notes;
}
