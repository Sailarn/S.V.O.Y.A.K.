import type { ClientMessage } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { handleSetAccess } from './access.ts';
import { handleSubmitAnswer } from './answers.ts';
import {
  handleAppeal,
  handleSetAppealRight,
  handleSettleAppeal,
  handleVoteAppeal,
} from './appeal.ts';
import { handlePresence } from './autoPass.ts';
import { handleSetCell } from './board.ts';
import { handleArmBuzzers, handleBuzz, handlePassQuestion } from './buzzer.ts';
import {
  handleEndWriting,
  handleFinishAnswers,
  handleJudgeNumbers,
  handleJudgePoints,
  handleJudgeSeat,
} from './everyoneAnswers.ts';
import { handleChooseStriker, handleStrikeTheme } from './final.ts';
import { handleOpenFinished } from './finished.ts';
import {
  handleBid,
  handleChooseAnswerer,
  handleChoosePrice,
  handlePassBid,
  handleSetStake,
  handleSkipWaiting,
} from './handover.ts';
import { handleJoin } from './join.ts';
import {
  handleChat,
  handleKick,
  handleLeave,
  handleReady,
  handleRemoveRoom,
} from './membership.ts';
import {
  handleModuleEnd,
  handleModuleInput,
  handleModuleOut,
  handleModulePress,
  handleModuleSettle,
  handleModuleUse,
} from './module.ts';
import { handlePause, isFrozenMove } from './pause.ts';
import {
  handleContinue,
  handleControlMedia,
  handleGiveUp,
  handleJumpToRound,
  handleNextStep,
  handleOpenLookBack,
  handlePick,
  handleRestart,
  handleSetPicker,
  handleShowQuestion,
  handleStart,
} from './play.ts';
import { handlePreloadProgress } from './preload.ts';
import { handleSetLiveRules } from './rules.ts';
import {
  handleAwardQuestion,
  handleChangeScore,
  handleExplainScores,
  handleSetScore,
} from './scores.ts';
import {
  handleAcceptName,
  handleAddSeat,
  handleMoveSeat,
  handleRemoveSeat,
  handleUpdateProfile,
} from './seats.ts';
import { resyncRoom, send } from './session.ts';
import { handleShowShare } from './share.ts';
import { handleAdvanceShow, handleChooseFirst } from './show.ts';
import {
  handleJudge,
  handleNumberAnswer,
  handlePointAnswer,
  handleSelectAnswer,
} from './verdict.ts';
import { handleWatchRooms } from './watchers.ts';

type Handler<Type extends ClientMessage['t']> = (
  socket: WebSocket,
  message: Extract<ClientMessage, { t: Type }>,
) => void;

/** One handler per client message (D-148): a message type added to the protocol without
 *  one here fails to compile, instead of being ignored without a word. */
const HANDLERS: { [Type in ClientMessage['t']]: Handler<Type> } = {
  // A clock-sync probe (D-55) — never tied to a room, so no presence check, just an
  // immediate echo with the server's own current time.
  ping: (socket, message) => send(socket, { t: 'pong', at: Date.now(), echo: message.at }),
  // A screen's report to the diagnostics log (D-137): its own socket listener reads it
  // (`diagnostics/sockets.ts`); nothing in the game acts on it.
  diag: () => {},
  join: (socket, message) => handleJoin(socket, message),
  resync: (socket) => resyncRoom(socket),
  start: (socket) => void handleStart(socket),
  restart: (socket) => handleRestart(socket),
  show_share: (socket, message) => handleShowShare(socket, message.shown),
  leave: (socket) => handleLeave(socket),
  remove_room: (socket) => handleRemoveRoom(socket),
  kick: (socket, message) => handleKick(socket, message.seat),
  ready: (socket, message) => handleReady(socket, message.ready),
  chat: (socket, message) => handleChat(socket, message.text),
  pick: (socket, message) => void handlePick(socket, message.themeIndex, message.questionIndex),
  choose_answerer: (socket, message) => handleChooseAnswerer(socket, message.seat),
  choose_price: (socket, message) => handleChoosePrice(socket, message.amount),
  bid: (socket, message) => handleBid(socket, message.amount),
  pass_bid: (socket) => handlePassBid(socket),
  set_stake: (socket, message) => handleSetStake(socket, message.amount),
  arm_buzzers: (socket) => handleArmBuzzers(socket),
  buzz: (socket, message) => handleBuzz(socket, message.at),
  pass_question: (socket) => void handlePassQuestion(socket),
  presence: (socket, message) => handlePresence(socket, message.hidden),
  submit_answer: (socket, message) => handleSubmitAnswer(socket, message.text),
  strike_theme: (socket, message) => void handleStrikeTheme(socket, message.themeIndex),
  choose_striker: (socket, message) => handleChooseStriker(socket, message.seat),
  judge: (socket, message) => void handleJudge(socket, message),
  select_answer: (socket, message) => void handleSelectAnswer(socket, message.label),
  point_answer: (socket, { x, y, ratio }) =>
    void handlePointAnswer(socket, ratio === undefined ? { x, y } : { x, y, ratio }),
  judge_points: (socket) => void handleJudgePoints(socket),
  number_answer: (socket, message) => void handleNumberAnswer(socket, message.text),
  judge_numbers: (socket) => void handleJudgeNumbers(socket),
  judge_seat: (socket, message) => void handleJudgeSeat(socket, message),
  finish_answers: (socket) => void handleFinishAnswers(socket),
  end_writing: (socket) => handleEndWriting(socket),
  open_finished: (socket, message) => handleOpenFinished(socket, message.heading),
  skip_waiting: (socket, message) => handleSkipWaiting(socket, message.seat),
  advance_show: (socket) => handleAdvanceShow(socket),
  choose_first: (socket, message) => handleChooseFirst(socket, message.seat),
  show_question: (socket) => handleShowQuestion(socket),
  next_step: (socket) => handleNextStep(socket),
  control_media: (socket, message) => handleControlMedia(socket, message),
  set_picker: (socket, message) => handleSetPicker(socket, message.seat),
  continue: (socket) => void handleContinue(socket),
  give_up: (socket) => void handleGiveUp(socket),
  open_look_back: (socket) => handleOpenLookBack(socket),
  set_live_rules: (socket, message) => handleSetLiveRules(socket, message.rules),
  set_access: (socket, message) => handleSetAccess(socket, message),
  pause: (socket, message) => handlePause(socket, message.paused),
  jump_to_round: (socket, message) => handleJumpToRound(socket, message.roundIndex),
  set_score: (socket, message) => handleSetScore(socket, message),
  explain_scores: (socket, message) => handleExplainScores(socket, message),
  change_score: (socket, message) => handleChangeScore(socket, message),
  award: (socket, message) => handleAwardQuestion(socket, message),
  profile: (socket, message) => handleUpdateProfile(socket, message),
  watch_rooms: (socket, message) => handleWatchRooms(socket, message.on),
  accept_name: (socket, message) => handleAcceptName(socket, message.seat),
  move_seat: (socket, message) => handleMoveSeat(socket, message),
  add_seat: (socket) => handleAddSeat(socket),
  remove_seat: (socket, message) => handleRemoveSeat(socket, message.seat),
  preload_progress: (socket, message) => handlePreloadProgress(socket, message),
  appeal: (socket, message) => handleAppeal(socket, message.kind),
  vote_appeal: (socket, message) => handleVoteAppeal(socket, message.right),
  settle_appeal: (socket, message) => handleSettleAppeal(socket, message.accept),
  set_appeal_right: (socket, message) => handleSetAppealRight(socket, message),
  module_out: (socket, message) => handleModuleOut(socket, message.message),
  module_use: (socket, message) => handleModuleUse(socket, message),
  module_press: (socket) => handleModulePress(socket),
  module_input: (socket, message) => handleModuleInput(socket, message.data),
  module_end: (socket) => handleModuleEnd(socket),
  module_settle: (socket, message) => void handleModuleSettle(socket, message.accept),
  set_cell: (socket, { themeIndex, questionIndex, played }) =>
    handleSetCell(socket, { themeIndex, questionIndex }, played),
};

/** Hands one checked message from a browser to whatever acts on it. Each handler decides
 *  for itself whether this sender may ask for it; a player's move during a pause never
 *  reaches one. */
export function handleMessage(socket: WebSocket, message: ClientMessage): void {
  if (isFrozenMove(socket, message.t)) return;

  // The map pairs each type with its own message; TypeScript can't follow that pairing
  // through an indexed call, so the lookup widens it once here.
  const handler = HANDLERS[message.t] as Handler<ClientMessage['t']>;
  handler(socket, message);
}
