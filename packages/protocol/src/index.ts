import type { ImportReport, PackSummary } from '@svoyak/siq';
import { z } from 'zod';
import { Appeal, SetAppealRight, SettleAppeal, VoteAppeal } from './appeals.ts';
import { DiagnosticReport } from './diagnostics.ts';
import {
  AcceptName,
  AddSeat,
  AdvanceShow,
  ChooseFirst,
  ChooseStriker,
  ControlMedia,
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
  ChangeVerdict,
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
  JudgePoints,
  JudgeSeat,
  Kicked,
  KickSeat,
  LeaveRoom,
  PassBid,
  PassQuestion,
  PickQuestion,
  PlaceBid,
  PointAnswer,
  RemoveRoom,
  RoomChanged,
  RoomRemoved,
  RoomsChanged,
  SelectAnswer,
  SendChat,
  SetReady,
  SetStake,
  StartGame,
  StrikeTheme,
  SubmitAnswer,
  UpdateProfile,
  WatchRooms,
} from './roomMessages.ts';
import { ShowShare } from './share.ts';

export * from './appeals.ts';
export * from './board.ts';
export * from './diagnostics.ts';
export * from './feed.ts';
export * from './game.ts';
export * from './hostMessages.ts';
export * from './media.ts';
export * from './messageBudget.ts';
export * from './moduleBridge.ts';
export * from './moduleCell.ts';
export * from './moduleManifest.ts';
export * from './points.ts';
export * from './preload.ts';
export * from './questionFlow.ts';
export * from './roomMessages.ts';
export * from './rooms.ts';
export * from './share.ts';
export * from './sounds.ts';
export * from './stats.ts';

/** The WebSocket endpoint path, shared so client and server can't drift. */
export const SOCKET_PATH = '/ws';

export const HEALTH_PATH = '/api/health';

export const HealthResponse = z.object({
  ok: z.literal(true),
  serverTime: z.number(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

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
  JoinRefused,
  RoomRemoved,
  RoomsChanged,
  Kicked,
  SeatChanged,
  SeatPreload,
  ModuleIn,
]);
export type ServerMessage = z.infer<typeof ServerMessage>;

/** What a client may ask for. Everything arriving from a browser is checked against this
 *  before anything acts on it. */
export const ClientMessage = z.discriminatedUnion('t', [
  Ping,
  JoinRoom,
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
  JudgeAnswer,
  SelectAnswer,
  PointAnswer,
  JudgePoints,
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
  ChangeVerdict,
  AwardQuestion,
  ContinueGame,
  GiveUp,
  EndWriting,
  FinishAnswers,
  SetLiveRules,
  SetAccess,
  PauseGame,
  JumpToRound,
  RestartGame,
  ShowShare,
  SetCell,
  SetScore,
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

export const PACKS_PATH = '/api/packs';

/** The host uploads the file as the request body and names it in this header, so nothing
 *  has to parse multipart just to move one file. */
export const PACK_NAME_HEADER = 'x-pack-name';

/** The server's own answer, so it is typed rather than re-validated: schemas guard what
 *  clients send, not what we send them. */
export interface PackUploadResult {
  packId: string;
  fileName: string;
  bytes: number;
  summary: PackSummary;
  report: ImportReport;
  /** Set when the server already had this pack: the same bytes, or the same questions in
   *  a different file (D-47). */
  knownAs?: { how: 'file' | 'questions'; fileName: string; packId: string; storedAt: number };
}

export interface ApiError {
  error: string;
}
