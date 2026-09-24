import type { GameRules } from '@svoyak/protocol';
import type { QuestionKind } from '@svoyak/siq';
import type { WebSocket } from 'ws';
import type { GameRecord } from '../game/record.ts';
import { judgeAnswer, judgeSeatAnswer, selectAnswer } from '../game/verdict.ts';
import { recordVerdict } from '../game/writing.ts';
import { type RoomRecord, takenSeats } from '../room.ts';
import { scoreVerdict } from '../scores.ts';
import { commit, packOf, seatOf, senderOf } from './session.ts';

/** How a verdict moves the answering seat's score — a noRisk question never costs anything,
 *  whatever the room's own penalty rule says; a stake or stakeAll question always costs the
 *  amount risked on a wrong answer, whatever it says too (D-52) — the whole point of
 *  staking is risking exactly that amount. Shared by the host's own verdict
 *  (`handleJudge`), its per-seat one (`handleJudgeSeat`) and an `options` question's
 *  automatic one (`handleSelectAnswer`) — the same rule decides it every way. The host's
 *  multiplier (handoff: JudgePad) scales it either way; a tapped option is always 1×. */
function verdictDelta(
  rules: GameRules,
  kind: QuestionKind | undefined,
  verdict: { correct: boolean; price: number; multiplier: number },
): number {
  const noRisk = kind === 'noRisk';
  const forcedPenalty = kind === 'stake' || kind === 'stakeAll';
  const costsOnWrong = forcedPenalty || (rules.penalty && !noRisk);
  const points = Math.round(verdict.price * verdict.multiplier);
  return verdict.correct ? points : costsOnWrong ? -points : 0;
}

/** The name of the open question's theme, for the feed's record of the verdict. */
function openThemeOf(game: GameRecord): string {
  const open = game.open;
  return open ? (game.rounds[game.roundIndex]?.themes[open.themeIndex]?.name ?? '') : '';
}

/** Scores a verdict and records it in the feed — the one way every verdict here lands. */
function land(
  room: RoomRecord,
  verdict: {
    seat: number;
    correct: boolean;
    delta: number;
    multiplier: number;
    price: number;
    theme: string;
  },
): void {
  scoreVerdict(room, verdict);
  if (room.game) recordVerdict(room.game, verdict);
  commit(room);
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
  const result = judgeAnswer(room.game, pack, [...takenSeats(room)], true);
  if (!result) return;

  const { winnerSeat: seat, price } = result;
  land(room, { seat, correct: true, delta: price, multiplier: 1, price, theme });
}

/** The host's verdict on whoever the race gave the floor to. Reads the pack for the
 *  question's price and right answer, the same way `handlePick` reads it for the prompt. */
export async function handleJudge(
  socket: WebSocket,
  verdict: { correct: boolean; multiplier: number },
): Promise<void> {
  const { correct, multiplier } = verdict;
  const sender = senderOf(socket, 'host');
  if (!sender?.room.game) return;

  const { room } = sender;
  const pack = await packOf(room);
  if (!pack || !room.game) return;

  const kind = room.game.open?.kind;
  const theme = openThemeOf(room.game);
  const result = judgeAnswer(room.game, pack, [...takenSeats(room)], correct);
  if (!result) return;

  const delta = verdictDelta(room.rules, kind, { correct, price: result.price, multiplier });
  land(room, { seat: result.winnerSeat, correct, delta, multiplier, price: result.price, theme });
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

  const kind = room.game.open.kind;
  const theme = openThemeOf(room.game);
  const result = selectAnswer(room.game, pack, [...takenSeats(room)], seat, label);
  if (!result) return;

  const delta = verdictDelta(room.rules, kind, { ...result, multiplier: 1 });
  const { correct, price } = result;
  land(room, { seat: result.winnerSeat, correct, delta, multiplier: 1, price, theme });
}

/** The host's verdict on one seat of a `forAll` question — every seated player answered at
 *  once, so this is called once per seat rather than once for the whole question. Reads the
 *  pack the same way `handleJudge` does. */
export async function handleJudgeSeat(
  socket: WebSocket,
  verdict: { seat: number; correct: boolean; multiplier: number },
): Promise<void> {
  const { seat, correct, multiplier } = verdict;
  const sender = senderOf(socket, 'host');
  if (!sender?.room.game) return;

  const { room } = sender;
  const pack = await packOf(room);
  if (!pack || !room.game) return;

  const kind = room.game.open?.kind;
  const theme = openThemeOf(room.game);
  const result = judgeSeatAnswer(room.game, pack, { seat, now: Date.now() });
  if (!result) return;

  const delta = verdictDelta(room.rules, kind, { correct, price: result.price, multiplier });
  land(room, { seat, correct, delta, multiplier, price: result.price, theme });
}
