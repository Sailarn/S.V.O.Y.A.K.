import { z } from 'zod';
import { Appeal, SetAppealRight, SettleAppeal, VoteAppeal } from './appeals.ts';
import { DiagnosticReport } from './diagnostics.ts';
import { FinishedOpened, OpenFinished } from './finishedQuestion.ts';
import {
  AcceptName,
  AddSeat,
  AdvanceShow,
  ChooseFirst,
  ChooseStriker,
  ControlMedia,
  ExplainScores,
  JumpToRound,
  MoveSeat,
  NextStep,
  PauseGame,
  RemoveSeat,
  RestartGame,
  SeatChanged,
  SetAccess,
  SetCell,
  SetLiveRules,
  SetPicker,
  SetScore,
  ShowQuestion,
} from './hostMessages.ts';
import {
  ModuleEnd,
  ModuleIn,
  ModuleInput,
  ModuleOut,
  ModulePress,
  ModuleSettle,
  ModuleUse,
} from './moduleCell.ts';
import { PreloadProgress, SeatPreload } from './preload.ts';
import {
  ArmBuzzers,
  AwardQuestion,
  Buzz,
  ChangeScore,
  ChooseAnswerer,
  ChoosePrice,
  ContinueGame,
  EndWriting,
  FinishAnswers,
  GiveUp,
  Joined,
  JoinRefused,
  JoinRoom,
  JudgeAnswer,
  JudgeNumbers,
  JudgePoints,
  JudgeSeat,
  Kicked,
  KickSeat,
  LeaveRoom,
  NumberAnswer,
  OpenLookBack,
  PassBid,
  PassQuestion,
  PickQuestion,
  PlaceBid,
  PointAnswer,
  RemoveRoom,
  Resync,
  RoomChanged,
  RoomPatched,
  RoomRemoved,
  RoomsChanged,
  SelectAnswer,
  SendChat,
  SetPresence,
  SetReady,
  SetStake,
  SkipWaiting,
  StartGame,
  StrikeTheme,
  SubmitAnswer,
  UpdateProfile,
  WatchRooms,
} from './roomMessages.ts';
import { ServiceChanged } from './service.ts';
import { ShowShare } from './share.ts';

/** First message on every connection. `serverTime` seeds the clock offset (D-07), refined
 *  from here on by `Ping`/`Pong` (D-55). */
export const Welcome = z.object({
  t: z.literal('welcome'),
  serverTime: z.number(),
});

/** A client's own periodic clock-sync probe (D-55) — carries its own send time so the
 *  reply can be matched back to it and a round trip measured. Distinct from the
 *  transport-level WebSocket ping/pong `server.ts`'s heartbeat already uses to detect a
 *  dead socket: this one is an application message, carrying a payload, never dropped
 *  silently. */
export const Ping = z.object({
  t: z.literal('ping'),
  at: z.number(),
});
export type Ping = z.infer<typeof Ping>;

/** The server's answer to `Ping`, echoing the client's own send time alongside its own
 *  current clock — enough for the client to estimate its offset from the server with the
 *  round trip's own latency corrected for (D-55), rather than assuming, as the one-off
 *  `welcome` sample does, that the message arrived instantly. */
export const Pong = z.object({
  t: z.literal('pong'),
  at: z.number(),
  echo: z.number(),
});
export type Pong = z.infer<typeof Pong>;

export const ServerMessage = z.discriminatedUnion('t', [
  Welcome,
  Pong,
  Joined,
  RoomChanged,
  RoomPatched,
  JoinRefused,
  RoomRemoved,
  RoomsChanged,
  Kicked,
  SeatChanged,
  SeatPreload,
  ServiceChanged,
  ModuleIn,
  FinishedOpened,
]);
export type ServerMessage = z.infer<typeof ServerMessage>;

/** What a client may ask for. Everything arriving from a browser is checked against this
 *  before anything acts on it. */
export const ClientMessage = z.discriminatedUnion('t', [
  Ping,
  JoinRoom,
  Resync,
  LeaveRoom,
  UpdateProfile,
  WatchRooms,
  StartGame,
  RemoveRoom,
  KickSeat,
  SetReady,
  SendChat,
  PickQuestion,
  ChooseAnswerer,
  ChoosePrice,
  PlaceBid,
  PassBid,
  SetStake,
  ArmBuzzers,
  Buzz,
  PassQuestion,
  SetPresence,
  JudgeAnswer,
  SelectAnswer,
  PointAnswer,
  JudgePoints,
  NumberAnswer,
  JudgeNumbers,
  SubmitAnswer,
  StrikeTheme,
  ChooseStriker,
  AdvanceShow,
  ChooseFirst,
  ShowQuestion,
  NextStep,
  ControlMedia,
  SetPicker,
  JudgeSeat,
  ChangeScore,
  AwardQuestion,
  ContinueGame,
  GiveUp,
  OpenLookBack,
  OpenFinished,
  EndWriting,
  SkipWaiting,
  FinishAnswers,
  SetLiveRules,
  SetAccess,
  PauseGame,
  JumpToRound,
  RestartGame,
  ShowShare,
  SetCell,
  SetScore,
  ExplainScores,
  MoveSeat,
  AddSeat,
  RemoveSeat,
  AcceptName,
  PreloadProgress,
  Appeal,
  VoteAppeal,
  SettleAppeal,
  SetAppealRight,
  DiagnosticReport,
  ModuleOut,
  ModuleUse,
  ModulePress,
  ModuleInput,
  ModuleEnd,
  ModuleSettle,
]);
export type ClientMessage = z.infer<typeof ClientMessage>;

/** Parses one raw frame from a client; `null` for anything that isn't a known message. */
export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const result = ClientMessage.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Parses one raw frame from the server; `null` for anything that isn't a known message. */
export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const result = ServerMessage.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
