import type { GameRules } from '@svoyak/protocol';
import type { QuestionKind } from '@svoyak/siq';
import type { WebSocket } from 'ws';
import { judgeAnswer, judgeSeatAnswer, selectAnswer } from '../game/verdict.ts';
import { addScore, takenSeats } from '../room.ts';
import { commit, packOf, seatOf, senderOf } from './session.ts';

/** How a verdict moves the answering seat's score — a noRisk question never costs anything,
 *  whatever the room's own penalty rule says; a stake or stakeAll question always costs the
 *  amount risked on a wrong answer, whatever it says too (D-52) — the whole point of
 *  staking is risking exactly that amount. Shared by the host's own verdict
 *  (`handleJudge`), its per-seat one (`handleJudgeSeat`) and an `options` question's
 *  automatic one (`handleSelectAnswer`) — the same rule decides it every way. */
function verdictDelta(
  rules: GameRules,
  kind: QuestionKind | undefined,
  verdict: { correct: boolean; price: number },
): number {
  const noRisk = kind === 'noRisk';
  const forcedPenalty = kind === 'stake' || kind === 'stakeAll';
  const costsOnWrong = forcedPenalty || (rules.penalty && !noRisk);
  return verdict.correct ? verdict.price : costsOnWrong ? -verdict.price : 0;
}

/** The host's verdict on whoever the race gave the floor to. Reads the pack for the
 *  question's price and right answer, the same way `handlePick` reads it for the prompt. */
export async function handleJudge(socket: WebSocket, correct: boolean): Promise<void> {
  const sender = senderOf(socket, 'host');
  if (!sender?.room.game) return;

  const { room } = sender;
  const pack = await packOf(room);
  if (!pack || !room.game) return;

  const kind = room.game.open?.kind;
  const result = judgeAnswer(room.game, pack, [...takenSeats(room)], correct);
  if (!result) return;

  const delta = verdictDelta(room.rules, kind, { correct, price: result.price });
  if (delta !== 0) addScore(room, result.winnerSeat, delta);
  commit(room);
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
  const result = selectAnswer(room.game, pack, [...takenSeats(room)], seat, label);
  if (!result) return;

  const delta = verdictDelta(room.rules, kind, result);
  if (delta !== 0) addScore(room, result.winnerSeat, delta);
  commit(room);
}

/** The host's verdict on one seat of a `forAll` question — every seated player answered at
 *  once, so this is called once per seat rather than once for the whole question. Reads the
 *  pack the same way `handleJudge` does. */
export async function handleJudgeSeat(
  socket: WebSocket,
  seat: number,
  correct: boolean,
): Promise<void> {
  const sender = senderOf(socket, 'host');
  if (!sender?.room.game) return;

  const { room } = sender;
  const pack = await packOf(room);
  if (!pack || !room.game) return;

  const kind = room.game.open?.kind;
  const result = judgeSeatAnswer(room.game, pack, seat);
  if (!result) return;

  const delta = verdictDelta(room.rules, kind, { correct, price: result.price });
  if (delta !== 0) addScore(room, seat, delta);
  commit(room);
}
