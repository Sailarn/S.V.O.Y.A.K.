import { type GameRules, type VerdictOutcome, verdictDelta } from '@svoyak/protocol';
import type { QuestionKind } from '@svoyak/siq';
import { note, type RoomRecord, seatName } from './room.ts';
import { countVerdict, recountVerdict } from './stats.ts';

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
      from,
      to: change.score,
      ...(change.reason ? { reason: change.reason } : {}),
    },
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
    outcome: VerdictOutcome;
    questionKind: QuestionKind;
    delta: number;
    multiplier: number;
    theme: string;
    price: number;
    /** The round the question was played in, when not the one on now. */
    round?: number;
  },
): void {
  const before = room.scores[verdict.seat] ?? 0;
  const subject = seatName(room, verdict.seat) ?? '';
  const round = verdict.round ?? room.game?.roundIndex ?? 0;
  if (verdict.delta !== 0) addScore(room, verdict.seat, verdict.delta);
  countVerdict(room, { round, seat: verdict.seat, outcome: verdict.outcome, delta: verdict.delta });
  note(room, {
    kind: 'event',
    who: subject,
    event: 'verdict',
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
    },
  });
}

/** The host changes a verdict already given (D-87), by the feed line that records it: right,
 *  wrong or pass, at a multiplier. Only that seat's score moves — by the difference between
 *  what the verdict did and what it does now; nothing else in the game is taken back. The
 *  line itself shows the verdict as it now stands, and a new line says what changed and who
 *  changed it. Refuses a line that is not a verdict, and a change that changes nothing. */
export function changeVerdict(
  room: RoomRecord,
  change: { entryId: string; outcome: VerdictOutcome; multiplier: number },
  hostName: string,
): boolean {
  const entry = room.feed.find((line) => line.id === change.entryId);
  const verdict = entry?.detail?.kind === 'verdict' ? entry.detail : null;
  if (!entry || !verdict) return false;
  const { outcome, multiplier } = change;
  if (verdict.outcome === outcome && verdict.multiplier === multiplier) return false;

  const rules: Pick<GameRules, 'penalty'> = room.rules;
  const delta = verdictDelta(rules, verdict.questionKind, {
    outcome,
    price: verdict.price,
    multiplier,
  });
  const difference = delta - verdict.delta;
  addScore(room, verdict.seat, difference);
  const { round, seat } = verdict;
  recountVerdict(room, {
    from: { round, seat, outcome: verdict.outcome, delta: verdict.delta },
    to: { round, seat, outcome, delta },
  });
  const from = { outcome: verdict.outcome, multiplier: verdict.multiplier };
  entry.detail = { ...verdict, outcome, multiplier, delta, changed: true };
  note(room, {
    kind: 'event',
    who: hostName,
    event: 'verdictChanged',
    detail: {
      kind: 'verdictChange',
      subject: verdict.subject,
      theme: verdict.theme,
      price: verdict.price,
      from,
      to: { outcome, multiplier },
      delta: difference,
    },
  });
  return true;
}
