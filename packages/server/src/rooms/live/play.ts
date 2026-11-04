import type { ControlMedia } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { clockNow } from '../game/pause.ts';
import { pickQuestion, showQuestion } from '../game/pick.ts';
import { setPicker } from '../game/pickClock.ts';
import { controlPlayback } from '../game/playback.ts';
import { liveQuestion } from '../game/record.ts';
import {
  closeQuestion,
  gameEnded,
  jumpToRound,
  roundDetail,
  roundFinished,
} from '../game/rounds.ts';
import { startRoundEnd, startShow } from '../game/show.ts';
import { nextStep } from '../game/steps.ts';
import { giveUpQuestion } from '../game/verdict.ts';
import { beginPlay, restartGame, startGame } from '../lifecycle.ts';
import { note, type RoomRecord, seatName, takenSeats } from '../room.ts';
import { closeRoundStats } from '../stats.ts';
import { settleDecidedAppeal } from './appeal.ts';
import { playNextFinalTheme, startFinalIfDue } from './final.ts';
import { commit, isPickerOrHost, nameOf, packOf, senderOf } from './session.ts';
import { scheduleShow } from './show.ts';

/** Only the host starts the game, whoever else asks, and only once — a second `start`
 *  while the pack is still being read is a no-op rather than a second attempt. Reading the
 *  pack is the one thing here that cannot be instant, which is why this waits on it before
 *  touching the room at all: a game that only half-started is worse than one that did not
 *  start yet. The game opens with the show (D-74), which hands over to the first round —
 *  its board, or its final — when it is over. */
export async function handleStart(socket: WebSocket): Promise<void> {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.startedAt !== null) return;

  const { room } = sender;
  // The pack cannot be read right now — nothing to build the board from. The host sees
  // nothing change and can try again.
  const pack = await packOf(room);
  if (!pack) return;

  startGame(room);
  beginPlay(room, pack);
  note(room, { kind: 'event', who: '', event: 'started' });
  if (room.game) startShow(room.game);
  commit(room);
  scheduleShow(room);
}

/** The host starts the game over (D-91) — from anywhere in it, the end screen included.
 *  Every clock the game ran stops with it: each one checks the game is still there. */
export function handleRestart(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.startedAt === null) return;

  const { room } = sender;
  restartGame(room);
  note(room, { kind: 'event', who: nameOf(room, sender.presence), event: 'restarted' });
  commit(room);
  scheduleShow(room);
}

/** The picker chooses a cell, or the host chooses one for them — the same as SIGame's own
 *  board, where either hand may touch it. Anyone else's pick is silently ignored, and so is
 *  one aimed at a cell that is already played or already open. Reads the pack for the
 *  question's own prompt, the same way `handleStart` reads it for the board. */
export async function handlePick(
  socket: WebSocket,
  themeIndex: number,
  questionIndex: number,
): Promise<void> {
  const sender = senderOf(socket);
  if (!sender?.room.game || !isPickerOrHost(sender.room, sender.presence)) return;

  const { room } = sender;
  // A final played SIGame's way opens its one question by striking, never by a pick.
  if (room.game?.rounds[room.game.roundIndex]?.kind === 'final') return;
  const pack = await packOf(room);
  if (!pack || !room.game) return;

  if (!pickQuestion(room.game, pack, { themeIndex, questionIndex }, [...takenSeats(room)])) return;
  commit(room);
}

/** The host moves on from a decided question back to the board (D-30). Refused while the
 *  question is still live — judging comes first. Closing the last question of the last
 *  round is what ends the game (`gameEnded`): the room stays exactly as it is, just marked
 *  so the end screen takes over (`phaseOf`) instead of the board. */
export async function handleContinue(socket: WebSocket): Promise<void> {
  const sender = senderOf(socket, 'host');
  if (sender) await continueFrom(sender.room);
}

/** The host's «Далі» from a decided question — by the host's hand or the automatic game's
 *  (D-152). Says whether it moved on. */
export async function continueFrom(room: RoomRecord): Promise<boolean> {
  const game = room.game;
  settleDecidedAppeal(room);
  if (!game || !closeQuestion(game, [...takenSeats(room)])) return false;

  // A final that plays every theme goes on to the next before the round counts as over.
  if (game.final?.roundIndex === game.roundIndex && room.rules.finalAllThemes) {
    if (await playNextFinalTheme(room)) {
      commit(room);
      return true;
    }
  }
  if (roundFinished(game)) closeRoundStats(room, game.roundIndex);
  if (gameEnded(game)) room.endedAt = Date.now();
  // A round with nothing left shows its results (D-92), everyone saying when they are
  // ready, until the host opens the next — which starts a final, or ends a game nobody
  // qualifies to finish, once its show is over.
  else if (roundFinished(game)) startRoundEnd(game);
  commit(room);
  return true;
}

/** The host ends the question outright — the clock ran out, everyone eligible has tried,
 *  or the host simply chooses to move on. Reads the pack for the right answer, the same
 *  way `handleJudge` does. */
export async function handleGiveUp(socket: WebSocket): Promise<void> {
  const sender = senderOf(socket, 'host');
  if (sender) await giveUpIn(sender.room);
}

/** Ends the open question unanswered — by the host's hand, or the automatic game's once the
 *  table's time ran out (D-152). Says whether it did. */
export async function giveUpIn(room: RoomRecord): Promise<boolean> {
  if (!room.game) return false;
  const pack = await packOf(room);
  if (!pack || !room.game || !giveUpQuestion(room.game, pack)) return false;
  commit(room);
  return true;
}

/** The host lets everyone go back to the open question's earlier steps (D-194): only while it
 *  is live and past its first step, when there is something to go back to. */
export function handleOpenLookBack(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  const open = sender?.room.game ? liveQuestion(sender.room.game) : null;
  if (!sender || !open || open.step === 0 || open.lookBack) return;
  open.lookBack = true;
  commit(sender.room);
}

/** The host moves the board to another round, straight to it with no show. Never once the
 *  game has ended — the end screen is the game's final standings, not a board to go back to. */
export function handleJumpToRound(socket: WebSocket, roundIndex: number): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game || sender.room.endedAt !== null) return;

  const left = game.roundIndex;
  if (!jumpToRound(game, roundIndex)) return;
  closeRoundStats(sender.room, left);
  const who = nameOf(sender.room, sender.presence);
  note(sender.room, { kind: 'event', who, event: 'roundJumped', detail: roundDetail(game) });
  commit(sender.room);
  void startFinalIfDue(sender.room);
}

/** The host moves on from the picked cell's theme and price to the question itself (D-77). */
export function handleShowQuestion(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game || !showQuestion(game, clockNow(game))) return;
  commit(sender.room);
}

/** The host gives the turn to pick to another seated player; the feed says to whom. */
export function handleSetPicker(socket: WebSocket, seat: number): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game || sender.room.endedAt !== null) return;

  const { room } = sender;
  if (!setPicker(game, seat, [...takenSeats(room)])) return;
  const subject = seatName(room, seat) ?? '';
  const who = nameOf(room, sender.presence);
  note(room, { kind: 'event', who, event: 'pickerChanged', detail: { kind: 'picker', subject } });
  commit(room);
}

/** The host moves the question's content on to its next step (D-80), or its media ending on
 *  the host's own screen does. */
export function handleNextStep(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game || !nextStep(game, clockNow(game))) return;
  commit(sender.room);
}

/** The host plays, pauses or seeks the shared clip of the question on screen, or of its
 *  answer once shown (D-88); every device follows. */
export function handleControlMedia(socket: WebSocket, control: ControlMedia): void {
  const sender = senderOf(socket, 'host');
  const open = sender?.room.game?.open;
  if (!sender?.room.game || !open || open.announcing) return;

  const playback =
    control.part === 'answer' ? open.answerPlayback : open.reveal ? null : open.playback;
  if (!playback) return;
  const { action, position } = control;
  controlPlayback(playback, { action, position }, clockNow(sender.room.game));
  commit(sender.room);
}
