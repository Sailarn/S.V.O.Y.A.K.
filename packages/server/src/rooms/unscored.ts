import {
  type AwardQuestion,
  answererPrice,
  type UnscoredEnding,
  verdictDelta,
} from '@svoyak/protocol';
import { clockNow } from './game/pause.ts';
import { boardCellOf, type GameRecord } from './game/record.ts';
import { colorsOf } from './playerColors.ts';
import { note, type RoomRecord, seatName, takenSeats } from './room.ts';
import { scoreVerdict } from './scores.ts';

type Open = NonNullable<GameRecord['open']>;

/** One question of one game, as a key: round, theme, question. */
function questionKey(game: GameRecord, open: Open): string {
  return `${game.roundIndex}:${open.themeIndex}:${open.questionIndex}`;
}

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
  // scored, whose «give it to» would score it twice.
  if (!game || !open?.reveal || open.module) return;
  const key = questionKey(game, open);
  if (room.unscoredNoted === key) return;
  room.unscoredNoted = key;
  if (Object.values(open.verdicts).some((verdict) => verdict.outcome === 'right')) return;

  const cell = boardCellOf(game, open);
  note(room, {
    kind: 'event',
    who: '',
    event: 'unscored',
    detail: {
      kind: 'unscored',
      theme: game.rounds[game.roundIndex]?.themes[open.themeIndex]?.name ?? '',
      price: answererPrice(open, cell?.price ?? 0),
      questionKind: open.kind,
      round: game.roundIndex,
      ending: endingOf(room, game, open),
      holder: holderOf(room, open),
      passed: [...open.passed, ...(open.awayPassed ?? [])]
        .map((seat) => seatName(room, seat))
        .filter((name): name is string => name !== null),
    },
  });
}

/** The host gives a question nobody scored on to a player after all, from its line: right
 *  or wrong, at a multiplier. It lands as a real verdict — score, statistics, its own line
 *  that can be changed later like any other (D-87) — and the question's line names who it
 *  went to. Nothing else in the game moves: the turn to pick stays where it is. Refuses a
 *  line that is not such a question, one already given away, and a seat nobody has held. */
export function awardQuestion(room: RoomRecord, award: Omit<AwardQuestion, 't'>): boolean {
  const entry = room.feed.find((line) => line.id === award.entryId);
  const detail = entry?.detail?.kind === 'unscored' ? entry.detail : null;
  const subject = seatName(room, award.seat);
  if (!entry || !detail || detail.awarded !== undefined || subject === null) return false;

  const { outcome, multiplier, seat } = award;
  const { price, questionKind, theme, round } = detail;
  const delta = verdictDelta(room.rules, questionKind, { outcome, price, multiplier });
  scoreVerdict(room, { seat, outcome, questionKind, delta, multiplier, theme, price, round });
  entry.detail = { ...detail, awarded: subject };
  entry.colors = { ...entry.colors, ...colorsOf(room, { who: subject }).colors };
  return true;
}
