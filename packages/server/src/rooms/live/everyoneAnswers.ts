import type { VerdictOutcome } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { judgePoints } from '../game/points.ts';
import { everyoneMarked, finishAllAnswer, markSeat } from '../game/verdict.ts';
import { endWriting } from '../game/writing.ts';
import type { RoomRecord } from '../room.ts';
import { landAll, openThemeOf } from './landing.ts';
import { commit, packOf, senderOf } from './session.ts';

/** A question everyone answers at once (D-132, D-106): the host's marks, the end of the
 *  writing, and the summing up that lands every verdict together. */

/** Sums up the live everyone-answers question and lands its verdicts (D-132). */
async function finishAnswers(room: RoomRecord): Promise<void> {
  const pack = await packOf(room);
  const questionKind = room.game?.open?.kind;
  if (!pack || !room.game || !questionKind) return;

  const theme = openThemeOf(room.game);
  const verdicts = finishAllAnswer(room.game, pack);
  if (verdicts) landAll(room, { questionKind, theme }, verdicts);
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
