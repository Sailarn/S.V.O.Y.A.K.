import type { AwardQuestion, UnscoredEnding } from '@svoyak/protocol';
import { clockNow } from './game/pause.ts';
import type { GameRecord } from './game/record.ts';
import { headingOf, noteQuestion, questionKey } from './questionLines.ts';
import { note, type RoomRecord, seatName, takenSeats } from './room.ts';
import { fitsOutcome } from './scoreLines.ts';
import { scoreVerdict } from './scores.ts';

type Open = NonNullable<GameRecord['open']>;

/** How the question came to its end, read off what is left of it. */
function endingOf(room: RoomRecord, game: GameRecord, open: Open): UnscoredEnding {
  const verdicts = Object.values(open.verdicts);
  if (verdicts.some((verdict) => verdict.outcome === 'wrong')) return 'wrong';
  const seats = [...takenSeats(room)];
  const passed = (seat: number) =>
    open.passed.includes(seat) || (open.awayPassed ?? []).includes(seat);
  if (seats.length > 0 && seats.every(passed)) return 'passed';
  const deadline = open.thinkDeadline;
  return deadline !== null && clockNow(game) >= deadline ? 'timeUp' : 'skipped';
}

/** Somebody who buzzed in and was never judged: the floor was theirs when the question ended. */
function holderOf(room: RoomRecord, open: Open): string | null {
  const seat = open.race?.winnerSeat ?? null;
  if (seat === null || open.verdicts[seat] !== undefined) return null;
  return seatName(room, seat);
}

/** A question that has just ended with nobody scoring on it gets its line in the feed, once
 *  (the host skipping it, everyone passing, the clock, every answer wrong): which question,
 *  how it ended, who held the answer then, who passed. Called on every change of the room;
 *  does nothing until a question is revealed, and nothing for one somebody got right. */
export function noteUnscored(room: RoomRecord): void {
  const game = room.game;
  const open = game?.open;
  // A module cell scores by its own result, line by line (D-225): no line saying nobody
  // scored.
  if (!game || !open?.reveal || open.module) return;
  const key = questionKey(game, open);
  if (room.unscoredNoted === key) return;
  room.unscoredNoted = key;
  if (Object.values(open.verdicts).some((verdict) => verdict.outcome === 'right')) return;

  const { theme, price, questionKind, round } = headingOf(game, open);
  const question = noteQuestion(room);
  note(room, {
    kind: 'event',
    who: '',
    event: 'unscored',
    ...(question ? { question } : {}),
    detail: {
      kind: 'unscored',
      theme,
      price,
      questionKind,
      round,
      ending: endingOf(room, game, open),
      holder: holderOf(room, open),
      passed: [...open.passed, ...(open.awayPassed ?? [])]
        .map((seat) => seatName(room, seat))
        .filter((name): name is string => name !== null),
    },
  });
}

/** Whether the seat already has a line of its own under a question's heading. */
function hasLine(room: RoomRecord, heading: string, seat: number): boolean {
  return room.feed.some(
    ({ question, closed, detail }) =>
      question === heading &&
      !closed &&
      (detail?.kind === 'verdict' || detail?.kind === 'moduleScore') &&
      detail.seat === seat,
  );
}

/** The host gives points for a question that is over to a player with no line under its
 *  heading (D-231). It lands as a real verdict: score, statistics, a line of its own that can
 *  be changed later like any other. Nothing else in the game moves: the turn to pick stays
 *  where it is. Refuses a line that is no such heading, points that do not fit the answer, a
 *  seat that has a line there, and one nobody has held. */
export function awardQuestion(room: RoomRecord, award: Omit<AwardQuestion, 't'>): boolean {
  const { entryId, outcome, seat, delta } = award;
  const entry = room.feed.find((line) => line.id === entryId);
  const detail = entry?.detail?.kind === 'question' ? entry.detail : null;
  if (!entry || entry.closed || !detail?.over || !fitsOutcome(outcome, delta)) return false;
  if (seatName(room, seat) === null || hasLine(room, entryId, seat)) return false;

  const { price, questionKind, theme, round } = detail;
  const verdict = { seat, outcome, questionKind, delta, multiplier: 1, theme, price, round };
  scoreVerdict(room, { ...verdict, question: entryId, given: true });
  return true;
}
