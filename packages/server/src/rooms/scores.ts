import type { VerdictOutcome } from '@svoyak/protocol';
import type { QuestionKind } from '@svoyak/siq';
import { noteQuestion } from './questionLines.ts';
import { note, type RoomRecord, seatName } from './room.ts';
import { countVerdict } from './stats.ts';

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
  change: { seat: number; score: number; reason?: string | undefined },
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
    detail: {
      kind: 'score',
      subject,
      seat: change.seat,
      round: room.game?.roundIndex ?? 0,
      from,
      to: change.score,
      ...(change.reason ? { reason: change.reason } : {}),
    },
  });
  return true;
}

/** The host's reason for totals typed over, given after the numbers: it lands on each seat's
 *  latest such line that has none. Whether any took it. */
export function explainScores(room: RoomRecord, seats: number[], reason: string): boolean {
  let explained = false;
  for (const seat of seats) {
    const line = room.feed.findLast(
      ({ closed, detail }) => !closed && detail?.kind === 'score' && detail.seat === seat,
    );
    if (line?.detail?.kind !== 'score' || line.detail.reason) continue;
    line.detail = { ...line.detail, reason };
    explained = true;
  }
  return explained;
}

/** A verdict moves the answerer's score, and the feed records it with everything the
 *  table may want to check afterwards: the score before, the change, and which question it
 *  was (D-66). Recorded even when nothing moves — a no-risk miss is still a verdict. */
export function scoreVerdict(
  room: RoomRecord,
  verdict: {
    seat: number;
    outcome: VerdictOutcome;
    questionKind: QuestionKind;
    delta: number;
    multiplier: number;
    theme: string;
    price: number;
    /** The round the question was played in, when not the one on now. */
    round?: number;
    /** The heading of the question it is for, when not the one open now. */
    question?: string;
    /** The host gave it from that heading, after the question was over. */
    given?: boolean;
  },
): void {
  const before = room.scores[verdict.seat] ?? 0;
  const subject = seatName(room, verdict.seat) ?? '';
  const round = verdict.round ?? room.game?.roundIndex ?? 0;
  const question = verdict.question ?? noteQuestion(room);
  if (verdict.delta !== 0) addScore(room, verdict.seat, verdict.delta);
  countVerdict(room, { round, seat: verdict.seat, outcome: verdict.outcome, delta: verdict.delta });
  note(room, {
    kind: 'event',
    who: subject,
    event: 'verdict',
    ...(question ? { question } : {}),
    detail: {
      kind: 'verdict',
      subject,
      seat: verdict.seat,
      questionKind: verdict.questionKind,
      round,
      outcome: verdict.outcome,
      before,
      delta: verdict.delta,
      multiplier: verdict.multiplier,
      theme: verdict.theme,
      price: verdict.price,
      ...(verdict.given ? { given: true } : {}),
    },
  });
}
