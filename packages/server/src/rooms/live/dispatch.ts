import type { ClientMessage } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { handleSubmitAnswer } from './answers.ts';
import { handleSetCell } from './board.ts';
import { handleArmBuzzers, handleBuzz, handlePassQuestion } from './buzzer.ts';
import { handleChooseStriker, handleStrikeTheme } from './final.ts';
import {
  handleBid,
  handleChooseAnswerer,
  handleChoosePrice,
  handlePassBid,
  handleSetStake,
} from './handover.ts';
import { handleJoin } from './join.ts';
import {
  handleChat,
  handleKick,
  handleLeave,
  handleReady,
  handleRemoveRoom,
} from './membership.ts';
import { handlePause, isFrozenMove } from './pause.ts';
import {
  handleContinue,
  handleControlMedia,
  handleGiveUp,
  handleJumpToRound,
  handleNextStep,
  handlePick,
  handleRestart,
  handleSetPicker,
  handleShowQuestion,
  handleStart,
} from './play.ts';
import { handlePreloadProgress } from './preload.ts';
import { handleSetLiveRules } from './rules.ts';
import { handleAwardQuestion, handleChangeVerdict, handleSetScore } from './scores.ts';
import {
  handleAcceptName,
  handleAddSeat,
  handleMoveSeat,
  handleRemoveSeat,
  handleUpdateProfile,
} from './seats.ts';
import { send } from './session.ts';
import { handleShowShare } from './share.ts';
import { handleAdvanceShow, handleChooseFirst } from './show.ts';
import {
  handleEndWriting,
  handleFinishAnswers,
  handleJudge,
  handleJudgePoints,
  handleJudgeSeat,
  handlePointAnswer,
  handleSelectAnswer,
} from './verdict.ts';
import { handleWatchRooms } from './watchers.ts';

/** Hands one checked message from a browser to whatever acts on it. Each handler decides
 *  for itself whether this sender may ask for it; a player's move during a pause never
 *  reaches one. */
export function handleMessage(socket: WebSocket, message: ClientMessage): void {
  if (isFrozenMove(socket, message.t)) return;

  // A clock-sync probe (D-55) — never tied to a room, so no presence check, just an
  // immediate echo with the server's own current time.
  if (message.t === 'ping') send(socket, { t: 'pong', at: Date.now(), echo: message.at });
  if (message.t === 'join') handleJoin(socket, message);
  if (message.t === 'start') void handleStart(socket);
  if (message.t === 'restart') handleRestart(socket);
  if (message.t === 'show_share') handleShowShare(socket, message.shown);
  if (message.t === 'leave') handleLeave(socket);
  if (message.t === 'remove_room') handleRemoveRoom(socket);
  if (message.t === 'kick') handleKick(socket, message.seat);
  if (message.t === 'ready') handleReady(socket, message.ready);
  if (message.t === 'chat') handleChat(socket, message.text);
  if (message.t === 'pick') void handlePick(socket, message.themeIndex, message.questionIndex);
  if (message.t === 'choose_answerer') handleChooseAnswerer(socket, message.seat);
  if (message.t === 'choose_price') handleChoosePrice(socket, message.amount);
  if (message.t === 'bid') handleBid(socket, message.amount);
  if (message.t === 'pass_bid') handlePassBid(socket);
  if (message.t === 'set_stake') handleSetStake(socket, message.amount);
  if (message.t === 'arm_buzzers') handleArmBuzzers(socket);
  if (message.t === 'buzz') handleBuzz(socket, message.at);
  if (message.t === 'pass_question') void handlePassQuestion(socket);
  if (message.t === 'submit_answer') handleSubmitAnswer(socket, message.text);
  if (message.t === 'strike_theme') void handleStrikeTheme(socket, message.themeIndex);
  if (message.t === 'choose_striker') handleChooseStriker(socket, message.seat);
  if (message.t === 'judge') void handleJudge(socket, message);
  if (message.t === 'select_answer') void handleSelectAnswer(socket, message.label);
  if (message.t === 'point_answer') void handlePointAnswer(socket, { x: message.x, y: message.y });
  if (message.t === 'judge_points') void handleJudgePoints(socket);
  if (message.t === 'judge_seat') void handleJudgeSeat(socket, message);
  if (message.t === 'finish_answers') void handleFinishAnswers(socket);
  if (message.t === 'end_writing') handleEndWriting(socket);
  if (message.t === 'advance_show') handleAdvanceShow(socket);
  if (message.t === 'choose_first') handleChooseFirst(socket, message.seat);
  if (message.t === 'show_question') handleShowQuestion(socket);
  if (message.t === 'next_step') handleNextStep(socket);
  if (message.t === 'control_media') handleControlMedia(socket, message);
  if (message.t === 'set_picker') handleSetPicker(socket, message.seat);
  if (message.t === 'continue') void handleContinue(socket);
  if (message.t === 'give_up') void handleGiveUp(socket);
  if (message.t === 'set_live_rules') handleSetLiveRules(socket, message.rules);
  if (message.t === 'pause') handlePause(socket, message.paused);
  if (message.t === 'jump_to_round') handleJumpToRound(socket, message.roundIndex);
  if (message.t === 'set_score') handleSetScore(socket, message);
  if (message.t === 'change_verdict') handleChangeVerdict(socket, message);
  if (message.t === 'award') handleAwardQuestion(socket, message);
  if (message.t === 'profile') handleUpdateProfile(socket, message);
  if (message.t === 'watch_rooms') handleWatchRooms(socket, message.on);
  if (message.t === 'accept_name') handleAcceptName(socket, message.seat);
  if (message.t === 'move_seat') handleMoveSeat(socket, message);
  if (message.t === 'add_seat') handleAddSeat(socket);
  if (message.t === 'remove_seat') handleRemoveSeat(socket, message.seat);
  if (message.t === 'preload_progress') handlePreloadProgress(socket, message);
  if (message.t === 'set_cell') {
    const { themeIndex, questionIndex, played } = message;
    handleSetCell(socket, { themeIndex, questionIndex }, played);
  }
}
