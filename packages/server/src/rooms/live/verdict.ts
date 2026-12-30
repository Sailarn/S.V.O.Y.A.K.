import {
  parseNumber,
  spotAsAnswer,
  type TappedSpot,
  type VerdictOutcome,
  verdictDelta,
} from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { answerNumber } from '../game/numbers.ts';
import { clockNow } from '../game/pause.ts';
import { answerPoint } from '../game/points.ts';
import { judgeAnswer, selectAnswer } from '../game/verdict.ts';
import { submitAnswer } from '../game/writing.ts';
import { type RoomRecord, takenSeats } from '../room.ts';
import { land, openThemeOf } from './landing.ts';
import { commit, packOf, seatOf, senderOf } from './session.ts';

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

/** The verdict a seat's own answer earns, the server judging it, lands as the host's would. */
type Judged = { price: number; correct: boolean } | null;

function landJudged(room: RoomRecord, seat: number, result: Judged): void {
  if (!result || !room.game?.open) return;
  const questionKind = room.game.open.kind;
  const { price } = result;
  const outcome = result.correct ? 'right' : 'wrong';
  const delta = verdictDelta(room.rules, questionKind, { outcome, price, multiplier: 1 });
  land(room, {
    seat,
    outcome,
    questionKind,
    delta,
    multiplier: 1,
    price,
    theme: openThemeOf(room.game),
  });
}

/** A spot on a picture-point question (D-106): the seat holding the floor's is judged at
 *  once, by the tolerance; on an everyone-answers question it is that seat's answer, kept
 *  until the host checks every spot. */
export async function handlePointAnswer(socket: WebSocket, spot: TappedSpot): Promise<void> {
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
  const now = clockNow(room.game);
  landJudged(room, seat, answerPoint(room.game, pack, [...takenSeats(room)], { seat, spot, now }));
}

/** A number on a number question: the seat holding the floor's is judged at once, by the
 *  deviation; on an everyone-answers question it is that seat's answer, kept until the host
 *  checks every number. Words that are no number are turned away. */
export async function handleNumberAnswer(socket: WebSocket, text: string): Promise<void> {
  const sender = senderOf(socket, 'player');
  const game = sender?.room.game;
  const value = parseNumber(text);
  if (!sender || !game?.open?.number || value === null) return;

  const { room } = sender;
  const seat = seatOf(room, sender.presence);
  if (seat === null) return;
  if (game.open.allAnswer) {
    if (submitAnswer(game, { seat, text: String(value), now: Date.now() })) commit(room);
    return;
  }

  const pack = await packOf(room);
  if (!pack || !room.game?.open) return;
  const now = clockNow(room.game);
  landJudged(
    room,
    seat,
    answerNumber(room.game, pack, [...takenSeats(room)], { seat, value, now }),
  );
}
