import {
  type OpenQuestion,
  questionClocks,
  type VerdictOutcome,
  verdictDelta,
} from '@svoyak/protocol';
import { answerNumber, judgeNumbers } from '@svoyak/server/game/numbers.ts';
import { answerPoint, judgePoints } from '@svoyak/server/game/points.ts';
import { armBuzzers, passQuestion, resolveRace } from '@svoyak/server/game/race.ts';
import {
  finishAllAnswer,
  giveUpQuestion,
  judgeAnswer,
  markSeat,
  selectAnswer,
} from '@svoyak/server/game/verdict.ts';
import { endWriting, recordVerdict, submitAnswer } from '@svoyak/server/game/writing.ts';
import {
  numberAnswer,
  optionAnswer,
  spotAnswer,
  textAnswer,
  writtenAnswer,
} from '@/screens/editor/preview/previewAnswers';
import { PREVIEW_SEATS, type PreviewGame } from '@/screens/editor/preview/previewGame';

const SEATS: number[] = [...PREVIEW_SEATS];
const OUTCOMES: readonly VerdictOutcome[] = ['right', 'wrong', 'pass'];

function drawOutcome({ random }: PreviewGame): VerdictOutcome {
  return OUTCOMES[Math.floor(random() * OUTCOMES.length)] ?? 'pass';
}

/** The players in the order they press the buzzer. */
function drawOrder({ random }: PreviewGame): number[] {
  return SEATS.map((seat) => ({ seat, at: random() }))
    .toSorted((one, other) => one.at - other.at)
    .map(({ seat }) => seat);
}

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

/** The host's verdict on whoever holds the floor, with what was said typed on its seat. */
export function judgeAloud(game: PreviewGame, outcome: VerdictOutcome, now: number): void {
  const { record, pack, question } = game;
  const seat = record.open?.race?.winnerSeat;
  if (seat == null) return;
  const said = outcome === 'pass' ? undefined : textAnswer(question, outcome === 'right');
  if (said && record.open?.kind !== 'secretNoQuestion') {
    submitAnswer(record, { seat, text: said, now });
  }
  const result = judgeAnswer(record, pack, SEATS, { outcome, now });
  if (result) land(game, { seat, outcome, price: result.price });
}

/** Whoever holds the floor answers: with a spot, a number or a choice, which the game judges
 *  itself, or aloud. */
function answerFloor(game: PreviewGame, outcome: VerdictOutcome, now: number): void {
  const { record, pack, question } = game;
  const open = record.open;
  const seat = open?.race?.winnerSeat;
  if (!open || seat == null) return;

  const correct = outcome === 'right';
  const label = open.options ? optionAnswer(open, question, correct) : undefined;
  if (outcome === 'pass' || (!open.point && !open.number && label === undefined)) {
    judgeAloud(game, outcome, now);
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

/** One player after another has a try at the buzzer, until somebody is right. */
function playRace(game: PreviewGame, open: OpenQuestion, now: number): void {
  const { record, rules } = game;
  const { thinkSeconds, answerSeconds } = questionClocks(open, rules);
  // All of it at the moment the buzzers opened: the timer has not run out on anybody.
  const at = open.race?.openedAt ?? now;
  for (const seat of drawOrder(game)) {
    const outcome = drawOutcome(game);
    if (outcome === 'pass') {
      passQuestion(record, seat, SEATS);
      continue;
    }
    armBuzzers(record, thinkSeconds, at);
    resolveRace(record, new Map([[seat, at]]), answerSeconds, at);
    answerFloor(game, outcome, at);
    if (open.reveal) return;
  }
}

/** Everybody's answers judged at once: by the game itself, or by the host's marks. */
function playEveryone(game: PreviewGame, open: OpenQuestion, now: number): void {
  const { record, pack, question } = game;
  const at = Math.min(now, open.answerDeadline ?? now);
  for (const seat of SEATS) {
    const outcome = drawOutcome(game);
    markSeat(record, { seat, outcome, multiplier: 1 });
    if (outcome === 'pass') continue;
    const text = writtenAnswer(open, question, outcome === 'right');
    if (text) submitAnswer(record, { seat, text, now: at });
  }
  endWriting(record, at);
  const judged = open.point
    ? judgePoints(record, pack, now)
    : open.number
      ? judgeNumbers(record, pack, now)
      : (finishAllAnswer(record, pack) ?? []);
  for (const verdict of judged) land(game, verdict);
}

/** How the made-up players did, drawn at random and all at once - right, wrong or a pass - and
 *  the answer with it. */
export function finishQuestion(game: PreviewGame, open: OpenQuestion, now: number): void {
  if (open.allAnswer) playEveryone(game, open, now);
  else if (open.race?.winnerSeat != null) {
    answerFloor(game, drawOutcome(game), Math.min(now, open.answerDeadline ?? now));
  } else playRace(game, open, now);
  // Nobody was right: the host shows the answer all the same.
  if (!open.reveal) giveUpQuestion(game.record, game.pack);
}
