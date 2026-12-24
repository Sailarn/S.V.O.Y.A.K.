import {
  type ChangeScore,
  type FeedDetail,
  isScoreLine,
  trimFeed,
  type VerdictOutcome,
  verdictDelta,
} from '@svoyak/protocol';
import { note, type RoomRecord } from './room.ts';
import { addScore } from './scores.ts';
import { recountVerdict, shiftScoresAfter } from './stats.ts';

// Changing any line that moved a score (D-231): a verdict, a module's points, a total typed
// over. The line shows how it now stands, and a new one says who changed what.

type ScoreDetail = Extract<FeedDetail, { kind: 'verdict' | 'moduleScore' | 'score' }>;

/** What a line counts as: an answer, or none (`null`), and its points. */
interface Standing {
  outcome: VerdictOutcome | null;
  delta: number;
}

/** Whether points can go with an answer: a right one never costs, a wrong one never earns, a
 *  pass is worth nothing. */
export function fitsOutcome(outcome: VerdictOutcome | null, delta: number): boolean {
  if (outcome === 'right') return delta >= 0;
  if (outcome === 'wrong') return delta <= 0;
  return outcome === null || delta === 0;
}

function scoreDetailOf(room: RoomRecord, entryId: string) {
  const entry = room.feed.find((line) => line.id === entryId);
  const detail = entry?.detail;
  if (!entry || entry.closed) return null;
  if (detail?.kind !== 'verdict' && detail?.kind !== 'moduleScore' && detail?.kind !== 'score') {
    return null;
  }
  return { entry, detail };
}

function standingOf(detail: ScoreDetail): Standing {
  if (detail.kind === 'score') return { outcome: null, delta: detail.to - detail.from };
  return { outcome: detail.outcome ?? null, delta: detail.delta };
}

/** Whether a line of this kind may count as this: a verdict is always an answer, a module's
 *  points stay one once marked, and a total typed over never is. */
function mayCountAs(detail: ScoreDetail, outcome: VerdictOutcome | null): boolean {
  if (detail.kind === 'score') return outcome === null;
  return outcome !== null || (detail.kind === 'moduleScore' && detail.outcome === undefined);
}

/** The line's detail as it stands after the change. */
function restated(room: RoomRecord, detail: ScoreDetail, to: Standing): ScoreDetail {
  const { outcome, delta } = to;
  if (detail.kind === 'score') return { ...detail, to: detail.from + delta, changed: true };
  if (detail.kind === 'moduleScore') {
    return { ...detail, ...(outcome ? { outcome } : {}), delta, changed: true };
  }
  if (outcome === null) return detail;
  const { questionKind, price, multiplier } = detail;
  const multiplied = verdictDelta(room.rules, questionKind, { outcome, price, multiplier });
  return {
    ...detail,
    outcome,
    delta,
    // Points typed by hand are no longer the price times anything.
    multiplier: multiplied === delta ? multiplier : 1,
    changed: true,
  };
}

function recount(room: RoomRecord, detail: ScoreDetail, change: { from: Standing; to: Standing }) {
  const { seat, round = 0 } = detail;
  if (seat === undefined) return;
  const { from, to } = change;
  // A total typed over is nobody's answer: the tallies never counted it.
  if (detail.kind === 'score') {
    shiftScoresAfter(room, { round, seat, delta: to.delta - from.delta });
    return;
  }
  recountVerdict(room, {
    from: { round, seat, outcome: from.outcome ?? 'module', delta: from.delta },
    to: { round, seat, outcome: to.outcome ?? 'module', delta: to.delta },
  });
}

/** Changes a score line: the answer it counts as and its points. Only that seat's score moves,
 *  by the difference; nothing else in the game is taken back. Refuses a line that moved no
 *  score or can no longer be changed, points that do not fit the answer, and a change that
 *  changes nothing. */
export function changeScoreLine(
  room: RoomRecord,
  change: Omit<ChangeScore, 't'>,
  who: string,
): boolean {
  const found = scoreDetailOf(room, change.entryId);
  if (!found || found.detail.seat === undefined) return false;
  const { entry, detail } = found;
  const from = standingOf(detail);
  const to: Standing = { outcome: change.outcome, delta: change.delta };
  if (!mayCountAs(detail, to.outcome) || !fitsOutcome(to.outcome, to.delta)) return false;
  if (from.outcome === to.outcome && from.delta === to.delta) return false;

  const delta = to.delta - from.delta;
  addScore(room, found.detail.seat, delta);
  recount(room, detail, { from, to });
  entry.detail = restated(room, detail, to);
  note(room, {
    kind: 'event',
    who,
    event: 'verdictChanged',
    detail: {
      kind: 'verdictChange',
      subject: detail.subject,
      from: { outcome: from.outcome },
      to: { outcome: to.outcome },
      delta,
    },
  });
  return true;
}

/** An accepted appeal makes a verdict right or wrong, at the multiplier it was given with. */
export function overturnVerdict(
  room: RoomRecord,
  verdict: { entryId: string; outcome: VerdictOutcome; multiplier: number },
  who: string,
): boolean {
  const { entryId, outcome, multiplier } = verdict;
  const detail = scoreDetailOf(room, entryId)?.detail;
  if (detail?.kind !== 'verdict') return false;
  const { questionKind, price } = detail;
  const delta = verdictDelta(room.rules, questionKind, { outcome, price, multiplier });
  return changeScoreLine(room, { entryId, outcome, delta }, who);
}

/** The game was started over: its score lines are history, dropped in time like any event. */
export function closeScoreLines(room: RoomRecord): void {
  const feed = (room.feed ?? []).map((entry) =>
    isScoreLine(entry) ? { ...entry, closed: true } : entry,
  );
  room.feed = trimFeed(feed);
}

/** A seat is gone and every one after it is one lower: the score lines follow their seats, and
 *  those of the seat removed can no longer be changed. */
export function shiftScoreLines(room: RoomRecord, removed: number): void {
  room.feed = (room.feed ?? []).map((entry) => {
    const { detail } = entry;
    if (!detail || !isScoreLine(entry) || !('seat' in detail) || detail.seat === undefined) {
      return entry;
    }
    if (detail.seat === removed) return { ...entry, closed: true };
    if (detail.seat < removed) return entry;
    return { ...entry, detail: { ...detail, seat: detail.seat - 1 } };
  });
}
