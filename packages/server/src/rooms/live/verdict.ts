import { type PointSpot, spotAsAnswer, type VerdictOutcome, verdictDelta } from '@svoyak/protocol';
import type { QuestionKind } from '@svoyak/siq';
import type { WebSocket } from 'ws';
import { clockNow } from '../game/pause.ts';
import { answerPoint, judgePoints } from '../game/points.ts';
import type { GameRecord } from '../game/record.ts';
import {
  everyoneMarked,
  finishAllAnswer,
  judgeAnswer,
  markSeat,
  selectAnswer,
} from '../game/verdict.ts';
import { endWriting, recordVerdict, submitAnswer } from '../game/writing.ts';
import { type RoomRecord, takenSeats } from '../room.ts';
import { scoreVerdict } from '../scores.ts';
import { commit, packOf, seatOf, senderOf } from './session.ts';

/** The name of the open question's theme, for the feed's record of the verdict. */
function openThemeOf(game: GameRecord): string {
  const open = game.open;
  return open ? (game.rounds[game.roundIndex]?.themes[open.themeIndex]?.name ?? '') : '';
}

interface LandingVerdict {
  seat: number;
  outcome: VerdictOutcome;
  questionKind: QuestionKind;
  delta: number;
  multiplier: number;
  price: number;
  theme: string;
}

/** Scores a verdict and records it in the feed, without telling the table yet. */
function score(room: RoomRecord, verdict: LandingVerdict): void {
  scoreVerdict(room, verdict);
  if (room.game) recordVerdict(room.game, verdict);
}

/** Scores a verdict and records it in the feed — the one way every verdict here lands. */
function land(room: RoomRecord, verdict: LandingVerdict): void {
  score(room, verdict);
  commit(room);
}

/** Every seat's verdict of an everyone-answers question, landing at once as the question
 *  is summed up (D-132) — the table hears of them together, with the reveal. */
function landAll(
  room: RoomRecord,
  question: { questionKind: QuestionKind; theme: string },
  verdicts: { seat: number; outcome: VerdictOutcome; multiplier: number; price: number }[],
): void {
  const { questionKind } = question;
  for (const { seat, outcome, multiplier, price } of verdicts) {
    const delta = verdictDelta(room.rules, questionKind, { outcome, price, multiplier });
    score(room, { ...question, seat, outcome, delta, multiplier, price });
  }
  commit(room);
}

/** Sums up the live everyone-answers question and lands its verdicts (D-132). */
async function finishAnswers(room: RoomRecord): Promise<void> {
  const pack = await packOf(room);
  const questionKind = room.game?.open?.kind;
  if (!pack || !room.game || !questionKind) return;

  const theme = openThemeOf(room.game);
  const verdicts = finishAllAnswer(room.game, pack);
  if (verdicts) landAll(room, { questionKind, theme }, verdicts);
}

/** A cat with no question (D-79): once it is handed over and its price is settled, the
 *  receiver simply gets the price — scored and recorded as a right answer — and the answer
 *  is shown. Nothing when the open question is anything else, or its price still waits. */
export async function acceptIfNoQuestion(room: RoomRecord): Promise<void> {
  const open = room.game?.open;
  if (open?.kind !== 'secretNoQuestion' || open.race?.winnerSeat == null) return;
  if (open.secretPrice?.chosen === null) return;

  const pack = await packOf(room);
  if (!pack || !room.game) return;
  const theme = openThemeOf(room.game);
  const result = judgeAnswer(room.game, pack, [...takenSeats(room)], { outcome: 'right' });
  if (!result) return;

  const { winnerSeat: seat, price } = result;
  const questionKind = 'secretNoQuestion';
  land(room, { seat, outcome: 'right', questionKind, delta: price, multiplier: 1, price, theme });
}

/** The host's verdict on whoever the race gave the floor to. Reads the pack for the
 *  question's price and right answer, the same way `handlePick` reads it for the prompt. */
export async function handleJudge(
  socket: WebSocket,
  verdict: { outcome: VerdictOutcome; multiplier: number; close?: boolean | undefined },
): Promise<void> {
  const { outcome, multiplier, close = false } = verdict;
  const sender = senderOf(socket, 'host');
  if (!sender?.room.game) return;

  const { room } = sender;
  const pack = await packOf(room);
  const questionKind = room.game?.open?.kind;
  if (!pack || !room.game || !questionKind) return;

  const theme = openThemeOf(room.game);
  const seats = [...takenSeats(room)];
  const result = judgeAnswer(room.game, pack, seats, {
    outcome,
    now: clockNow(room.game),
    closes: close,
  });
  if (!result) return;

  const { winnerSeat: seat, price } = result;
  const delta = verdictDelta(room.rules, questionKind, { outcome, price, multiplier });
  land(room, { seat, outcome, questionKind, delta, multiplier, price, theme });
}

/** The seat the buzzer race gave the floor to taps straight off the pack's own lettered
 *  `options` instead of answering aloud — always that seat's own pick, the same "never
 *  anyone else's seat" rule `handleBuzz` already follows. Judged the instant it arrives
 *  (`selectAnswer`), the same verdict `handleJudge` would reach by the host's hand. */
export async function handleSelectAnswer(socket: WebSocket, label: string): Promise<void> {
  const sender = senderOf(socket, 'player');
  if (!sender?.room.game) return;

  const { room } = sender;
  const seat = seatOf(room, sender.presence);
  if (seat === null || room.game?.open?.race?.winnerSeat !== seat) return;

  const pack = await packOf(room);
  if (!pack || !room.game?.open) return;

  const questionKind = room.game.open.kind;
  const theme = openThemeOf(room.game);
  const result = selectAnswer(room.game, pack, [...takenSeats(room)], { seat, label });
  if (!result) return;

  const { price } = result;
  const outcome = result.correct ? 'right' : 'wrong';
  const delta = verdictDelta(room.rules, questionKind, { outcome, price, multiplier: 1 });
  land(room, { seat, outcome, questionKind, delta, multiplier: 1, price, theme });
}

/** The host's silent mark on one seat of an everyone-answers question (D-132): only the
 *  host sees it, until the last seat's mark sums the question up. */
export async function handleJudgeSeat(
  socket: WebSocket,
  mark: { seat: number; outcome: VerdictOutcome; multiplier: number },
): Promise<void> {
  const sender = senderOf(socket, 'host');
  if (!sender?.room.game) return;

  const { room } = sender;
  if (!markSeat(sender.room.game, mark)) return;
  if (everyoneMarked(sender.room.game)) await finishAnswers(room);
  else commit(room);
}

/** The host sums up an everyone-answers question (D-132): a seat without a mark is wrong. */
export async function handleFinishAnswers(socket: WebSocket): Promise<void> {
  const sender = senderOf(socket, 'host');
  if (sender?.room.game) await finishAnswers(sender.room);
}

/** The host ends an everyone-answers question's writing before its clock (D-132). */
export function handleEndWriting(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  if (sender?.room.game && endWriting(sender.room.game, Date.now())) commit(sender.room);
}

/** A spot on a picture-point question (D-106): the seat holding the floor's is judged at
 *  once, by the tolerance; on an everyone-answers question it is that seat's answer, kept
 *  until the host checks every spot. */
export async function handlePointAnswer(socket: WebSocket, spot: PointSpot): Promise<void> {
  const sender = senderOf(socket, 'player');
  const game = sender?.room.game;
  if (!sender || !game?.open?.point) return;

  const { room } = sender;
  const seat = seatOf(room, sender.presence);
  if (seat === null) return;
  if (game.open.allAnswer) {
    if (submitAnswer(game, { seat, text: spotAsAnswer(spot), now: Date.now() })) commit(room);
    return;
  }

  const pack = await packOf(room);
  if (!pack || !room.game?.open) return;
  const questionKind = room.game.open.kind;
  const theme = openThemeOf(room.game);
  const result = answerPoint(room.game, pack, [...takenSeats(room)], {
    seat,
    spot,
    now: clockNow(room.game),
  });
  if (!result) return;

  const { price } = result;
  const outcome = result.correct ? 'right' : 'wrong';
  const delta = verdictDelta(room.rules, questionKind, { outcome, price, multiplier: 1 });
  land(room, { seat, outcome, questionKind, delta, multiplier: 1, price, theme });
}

/** The host checks every spot of an everyone-answers picture-point question at once
 *  (D-106): each seat's verdict lands as the host's own would. */
export async function handleJudgePoints(socket: WebSocket): Promise<void> {
  const sender = senderOf(socket, 'host');
  if (!sender?.room.game) return;

  const { room } = sender;
  const pack = await packOf(room);
  const questionKind = room.game?.open?.kind;
  if (!pack || !room.game || !questionKind) return;

  const theme = openThemeOf(room.game);
  const verdicts = judgePoints(room.game, pack, Date.now());
  if (verdicts.length > 0) landAll(room, { questionKind, theme }, verdicts);
}
