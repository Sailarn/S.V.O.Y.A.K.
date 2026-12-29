import {
  answererPrice,
  type BoardQuestion,
  type OpenQuestion,
  parseRightPoint,
  type RevealedAnswer,
  type SeatMark,
  type VerdictOutcome,
} from '@svoyak/protocol';
import { type Pack, type Question, SECRET_KINDS } from '@svoyak/siq';
import { releasePlayback } from './playback.ts';
import { isOut } from './race.ts';
import { boardCellOf, type GameRecord, liveQuestion, packQuestionOf } from './record.ts';

/** The open question's own cell, both halves: the board's (price, played) and the pack's
 *  (the right answer). Null when either is missing — a pack that no longer matches. */
function cellsOf(
  game: GameRecord,
  pack: Pack,
  open: OpenQuestion,
): { boardQuestion: BoardQuestion; question: Question } | null {
  const boardQuestion = boardCellOf(game, open);
  const question = packQuestionOf(game, pack, open);
  return boardQuestion && question ? { boardQuestion, question } : null;
}

/** The answer as the table sees it: a picture-point question's with its right spot (D-106). */
export function revealedAnswerOf(question: Question, byPoint: boolean): RevealedAnswer {
  const { right, answerContent: content, comment } = question;
  const spot = byPoint ? parseRightPoint(right[0]) : null;
  return {
    right,
    content,
    ...(comment ? { comment } : {}),
    ...(spot ? { point: { x: spot.x, y: spot.y } } : {}),
  };
}

/** Decides the question for the whole table: the answer is revealed and the cell spent. */
function revealAndSpend(
  open: OpenQuestion,
  cells: { boardQuestion: BoardQuestion; question: Question },
): void {
  open.reveal = revealedAnswerOf(cells.question, open.point !== undefined);
  cells.boardQuestion.played = true;
  cells.boardQuestion.opened = true;
}

/** A verdict as the host gives it: right, wrong or pass, when, and whether a wrong one
 *  closes the question outright (a 50/50 whose other answer is now certain). */
export interface Verdict {
  outcome: VerdictOutcome;
  now?: number;
  closes?: boolean;
}

/** The host's verdict on whoever the race, hand-over or auction gave the floor to. A right
 *  answer closes the question outright: the cell is spent and the answer revealed. A wrong
 *  one shuts that seat out of this question and reopens the buzzers for whoever is left —
 *  `thinkDeadline` stays exactly where `resolveRace` paused it when this seat won the race,
 *  untouched here, so the table's own buzzing-in time never moves just because judging
 *  took a while (D-54) — unless every seated player has now tried, the table's own clock
 *  had already run out the moment this seat buzzed, or the kind only ever gives one seat a
 *  turn at all (`secret`, `stake` — answered alone, so a wrong guess ends it exactly like
 *  everyone having tried), or only right choices are left untried on a lettered-options
 *  question, or the host closes it with the wrong verdict (`closes`: a 50/50 whose other
 *  answer is now certain) — in which case the question closes anyway, revealed, with
 *  nobody having answered it. Refuses when there is no winner waiting to be judged, which
 *  includes a `secret` question whose price is still to be chosen, and once the question
 *  is already decided — a verdict pressed twice scores once.
 *  Scoring the verdict is the caller's job: scores live on the room, not the game. */
export function judgeAnswer(
  game: GameRecord,
  pack: Pack,
  seatedSeats: number[],
  { outcome, now = Date.now(), closes = false }: Verdict,
): { winnerSeat: number; price: number } | null {
  const open = liveQuestion(game);
  if (!open?.race || open.race.winnerSeat === null) return null;
  if (open.secretPrice?.chosen === null) return null;
  const winnerSeat = open.race.winnerSeat;

  const cells = cellsOf(game, pack, open);
  if (!cells) return null;

  // What this seat played for: a wrong choice lowers the price only for those after it.
  const price = answererPrice(open, cells.boardQuestion.price);
  if (outcome === 'wrong') open.lockedOut.push(winnerSeat);

  const answersAlone =
    SECRET_KINDS.includes(open.kind) || open.kind === 'stake' || open.kind === 'noRisk';
  const everyoneHasTried = answersAlone || seatedSeats.every((seat) => isOut(open, seat));
  // Whether the table's own clock had already run out at the moment this seat's buzz was
  // accepted (when `resolveRace` paused it) — not whether `now` (judging can take a while)
  // is past it, which `thinkDeadline` being paused makes irrelevant.
  const timeIsUp =
    open.thinkDeadline !== null && open.pausedAt !== null && open.pausedAt >= open.thinkDeadline;
  // Every choice left untried is a right one: nothing is left to guess, so the answer is
  // shown and nobody scores — SIGame's own rule (`oneOptionLeft`).
  const onlyRightLeft =
    open.options?.every(
      (option) =>
        open.wrongLabels.includes(option.label) || cells.question.right.includes(option.label),
    ) ?? false;
  // A pass (D-87) ends the question for everyone: the answer is shown, nobody scores.
  if (outcome !== 'wrong' || closes || everyoneHasTried || timeIsUp || onlyRightLeft) {
    revealAndSpend(open, cells);
    // Whoever answered correctly picks next; a question nobody took leaves the previous
    // picker's turn untouched. In turn-taking the turn moves on its own (`closeQuestion`).
    if (outcome === 'right' && !game.turnTaking) game.pickerSeat = winnerSeat;
  } else {
    open.race = null;
    open.answerDeadline = null;
    if (game.fallingPrice && open.wrongLabels.length > 0) open.priceDrops = open.wrongLabels.length;
    // The question goes on for the rest: its clip runs again from where it stopped.
    releasePlayback(open.playback, now);
    if (open.background) releasePlayback(open.background.playback, now);
  }

  return { winnerSeat, price };
}

/** The seat the buzzer race gave the floor to taps straight off the pack's own lettered
 *  `options` instead of answering aloud — judged immediately against the pack's own right
 *  answer, reaching the exact same outcome `judgeAnswer` would from the host's own hand, so
 *  it reuses it rather than repeating what a right or wrong verdict does. Refused for a
 *  question the pack gave no options to, a label it never offered, a seat that is not the
 *  one currently holding the floor, or once the question is already revealed. A wrong pick
 *  stays in `wrongLabels` for the rest of the question, so whoever answers next can see
 *  what is already ruled out. */
export function selectAnswer(
  game: GameRecord,
  pack: Pack,
  seatedSeats: number[],
  { seat, label }: { seat: number; label: string },
): { winnerSeat: number; price: number; correct: boolean } | null {
  const open = liveQuestion(game);
  if (!open?.options?.some((option) => option.label === label)) return null;
  if (open.race?.winnerSeat !== seat) return null;

  const question = packQuestionOf(game, pack, open);
  if (!question) return null;

  const correct = question.right.includes(label);
  if (!correct && !open.wrongLabels.includes(label)) open.wrongLabels.push(label);

  const verdict = judgeAnswer(game, pack, seatedSeats, { outcome: correct ? 'right' : 'wrong' });
  return verdict && { ...verdict, correct };
}

/** The host's verdict on one seat of an everyone-answers question — `forAll`, or `stakeAll`
 *  once every seat has staked — kept as a silent mark (D-132): nothing scores and the table
 *  sees nothing until the question is summed up (`finishAllAnswer`). Given as soon as
 *  writing opens, so a seat answering aloud is judged without waiting for the clock, and
 *  changeable until the reveal. Refuses for a seat not taking part, before writing has
 *  opened, or once the question is decided. */
export function markSeat(
  game: GameRecord,
  mark: { seat: number; outcome: VerdictOutcome; multiplier: number },
): boolean {
  const { seat, outcome, multiplier } = mark;
  const open = liveQuestion(game);
  if (!open?.allAnswer?.pending.includes(seat) || open.answerDeadline === null) return false;
  open.allAnswer.marks = { ...open.allAnswer.marks, [seat]: { outcome, multiplier } };
  return true;
}

/** Whether every seat of the live everyone-answers question has the host's mark. */
export function everyoneMarked(game: GameRecord): boolean {
  const allAnswer = liveQuestion(game)?.allAnswer;
  return allAnswer?.pending.every((seat) => allAnswer.marks?.[seat] !== undefined) ?? false;
}

/** A seat the host never marked is wrong when the question is summed up (D-132). */
const UNMARKED: SeatMark = { outcome: 'wrong', multiplier: 1 };

/** Sums up an everyone-answers question (D-132): every seat's verdict, its mark or wrong
 *  without one, priced — `stakeAll` against the seat's own stake, not the board's shared
 *  price — and the answer revealed. Scoring the verdicts is the caller's job. Refuses before
 *  writing has opened, or once the question is decided. */
export function finishAllAnswer(
  game: GameRecord,
  pack: Pack,
): (SeatMark & { seat: number; price: number })[] | null {
  const open = liveQuestion(game);
  if (!open?.allAnswer || open.answerDeadline === null) return null;

  const cells = cellsOf(game, pack, open);
  if (!cells) return null;

  const { pending, marks } = open.allAnswer;
  const priceOf = (seat: number) =>
    open.kind === 'stakeAll' ? (open.stakeAll?.stakes[seat] ?? 0) : cells.boardQuestion.price;
  open.allAnswer = { pending: [] };
  revealAndSpend(open, cells);
  return pending.map((seat) => ({ seat, ...(marks?.[seat] ?? UNMARKED), price: priceOf(seat) }));
}

/** The host ends the question outright — nobody credited, whichever stage it was in
 *  (waiting for a buzz, or a winner not yet judged). The same reveal a normal close ends
 *  with, just reached by the host's own choice instead of the clock or the last seat
 *  running out. Refuses once the question is already decided, or if there is none open. */
export function giveUpQuestion(game: GameRecord, pack: Pack): boolean {
  const open = liveQuestion(game);
  if (!open) return false;

  const cells = cellsOf(game, pack, open);
  if (!cells) return false;

  revealAndSpend(open, cells);
  return true;
}
