import { type OpenQuestion, type VerdictOutcome, verdictDelta } from '@svoyak/protocol';
import { answerNumber, judgeNumbers } from '@svoyak/server/game/numbers.ts';
import { answerPoint, judgePoints } from '@svoyak/server/game/points.ts';
import {
  finishAllAnswer,
  judgeAnswer,
  markSeat,
  selectAnswer,
} from '@svoyak/server/game/verdict.ts';
import { recordVerdict, submitAnswer } from '@svoyak/server/game/writing.ts';
import {
  numberAnswer,
  optionAnswer,
  spotAnswer,
  textAnswer,
} from '@/screens/editor/preview/previewAnswers';
import { PREVIEW_SEATS, type PreviewGame, RIVAL } from '@/screens/editor/preview/previewGame';

const SEATS: number[] = [...PREVIEW_SEATS];

/** Scores a verdict and keeps it on the seat's card, as the server does. */
function land(
  game: PreviewGame,
  verdict: { seat: number; outcome: VerdictOutcome; price: number },
): void {
  const open = game.record.open;
  if (!open) return;
  const { seat, outcome, price } = verdict;
  const delta = verdictDelta(game.rules, open.kind, { outcome, price, multiplier: 1 });
  game.scores[seat] = (game.scores[seat] ?? 0) + delta;
  recordVerdict(game.record, { seat, outcome, delta });
}

/** The host's verdict on an answer given aloud, with what was said typed on its seat. */
export function judgeAloud(game: PreviewGame, correct: boolean, now: number): void {
  const { record, pack, question } = game;
  const seat = record.open?.race?.winnerSeat;
  if (seat == null) return;
  const text = textAnswer(question, correct);
  if (text && record.open?.kind !== 'secretNoQuestion') submitAnswer(record, { seat, text, now });
  const outcome = correct ? 'right' : 'wrong';
  const result = judgeAnswer(record, pack, SEATS, { outcome, now });
  if (result) land(game, { seat, outcome, price: result.price });
}

/** The seat holding the floor answers: a spot, a number or a choice, judged by the game itself,
 *  or aloud. */
export function answerFloor(game: PreviewGame, correct: boolean, now: number): void {
  const { record, pack, question } = game;
  const open = record.open;
  const seat = open?.race?.winnerSeat;
  if (!open || seat == null) return;

  const label = open.options ? optionAnswer(question, correct) : undefined;
  if (!open.point && !open.number && label === undefined) {
    judgeAloud(game, correct, now);
    return;
  }
  const result = open.point
    ? answerPoint(record, pack, SEATS, { seat, spot: spotAnswer(open, question, correct), now })
    : open.number
      ? answerNumber(record, pack, SEATS, {
          seat,
          value: numberAnswer(open, question, correct),
          now,
        })
      : selectAnswer(record, pack, SEATS, { seat, label: label ?? '' });
  if (result)
    land(game, { seat, outcome: result.correct ? 'right' : 'wrong', price: result.price });
}

/** On a question everybody answers, only the second player is wrong. */
export function answersRight(seat: number): boolean {
  return seat !== RIVAL;
}

/** Everybody's answers judged at once: by the game itself, or by the host's marks. */
export function judgeEveryone(game: PreviewGame, open: OpenQuestion, now: number): void {
  const { record, pack } = game;
  const judged = open.point
    ? judgePoints(record, pack, now)
    : open.number
      ? judgeNumbers(record, pack, now)
      : judgeByMarks(game);
  for (const verdict of judged) land(game, verdict);
}

function judgeByMarks({ record, pack }: PreviewGame) {
  for (const seat of PREVIEW_SEATS) {
    markSeat(record, { seat, outcome: answersRight(seat) ? 'right' : 'wrong', multiplier: 1 });
  }
  return finishAllAnswer(record, pack) ?? [];
}
