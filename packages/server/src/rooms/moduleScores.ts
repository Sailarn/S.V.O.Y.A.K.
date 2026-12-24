import type { QuestionKind } from '@svoyak/siq';
import { noteQuestion } from './questionLines.ts';
import { note, type RoomRecord, seatName } from './room.ts';
import { addScore } from './scores.ts';
import { countVerdict } from './stats.ts';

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
  questionKind?: QuestionKind;
}

/** Moves the seat's score, counts the points for the round, and writes the line. */
export function scoreModule(room: RoomRecord, score: ModuleScore): void {
  const before = room.scores[score.seat] ?? 0;
  const subject = seatName(room, score.seat) ?? '';
  const round = room.game?.roundIndex ?? 0;
  const question = noteQuestion(room);
  addScore(room, score.seat, score.delta);
  countVerdict(room, { round, seat: score.seat, outcome: 'module', delta: score.delta });
  note(room, {
    kind: 'event',
    who: subject,
    event: 'moduleScore',
    ...(question ? { question } : {}),
    detail: {
      kind: 'moduleScore',
      subject,
      seat: score.seat,
      round,
      theme: score.theme,
      price: score.price,
      ...(score.questionKind ? { questionKind: score.questionKind } : {}),
      before,
      delta: score.delta,
      ...(score.reason ? { reason: score.reason } : {}),
    },
  });
}
