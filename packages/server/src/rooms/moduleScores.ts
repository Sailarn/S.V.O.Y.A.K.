import { note, type RoomRecord, seatName } from './room.ts';
import { addScore } from './scores.ts';
import { countVerdict, recountVerdict } from './stats.ts';

// A module cell's points as lines of their own (D-225): each seat's share of an accepted
// result moves its score, counts in the statistics, and stays in the feed for the host to
// change, as a verdict does.

/** One seat's points from a module cell the host accepted, and which cell it was. */
export interface ModuleScore {
  seat: number;
  delta: number;
  reason?: string;
  theme: string;
  price: number;
}

/** Moves the seat's score, counts the points for the round, and writes the line. */
export function scoreModule(room: RoomRecord, score: ModuleScore): void {
  const before = room.scores[score.seat] ?? 0;
  const subject = seatName(room, score.seat) ?? '';
  const round = room.game?.roundIndex ?? 0;
  addScore(room, score.seat, score.delta);
  countVerdict(room, { round, seat: score.seat, outcome: 'module', delta: score.delta });
  note(room, {
    kind: 'event',
    who: subject,
    event: 'moduleScore',
    detail: {
      kind: 'moduleScore',
      subject,
      seat: score.seat,
      round,
      theme: score.theme,
      price: score.price,
      before,
      delta: score.delta,
      ...(score.reason ? { reason: score.reason } : {}),
    },
  });
}

/** The host sets a module line's points again: only that seat's score moves, by the
 *  difference; the line shows the points as they now stand, and a score line says who changed
 *  what. Refuses a line that is not a module's, and a change that changes nothing. */
export function changeModuleScore(
  room: RoomRecord,
  change: { entryId: string; delta: number },
  hostName: string,
): boolean {
  const entry = room.feed.find((line) => line.id === change.entryId);
  const scored = entry?.detail?.kind === 'moduleScore' ? entry.detail : null;
  if (!entry || !scored || scored.delta === change.delta) return false;

  const from = room.scores[scored.seat] ?? 0;
  const difference = change.delta - scored.delta;
  addScore(room, scored.seat, difference);
  const { round, seat } = scored;
  recountVerdict(room, {
    from: { round, seat, outcome: 'module', delta: scored.delta },
    to: { round, seat, outcome: 'module', delta: change.delta },
  });
  entry.detail = { ...scored, delta: change.delta, changed: true };
  note(room, {
    kind: 'event',
    who: hostName,
    event: 'scoreChanged',
    detail: { kind: 'score', subject: scored.subject, from, to: from + difference },
  });
  return true;
}
