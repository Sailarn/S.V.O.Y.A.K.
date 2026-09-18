import type { ImportReport, PackSummary } from '@svoyak/siq';
import { z } from 'zod';
import {
  ArmBuzzers,
  Buzz,
  ChooseAnswerer,
  ContinueGame,
  GiveUp,
  Joined,
  JoinRefused,
  JoinRoom,
  JudgeAnswer,
  JudgeSeat,
  Kicked,
  KickSeat,
  LeaveRoom,
  PassBid,
  PickQuestion,
  PlaceBid,
  RemoveRoom,
  RoomChanged,
  RoomRemoved,
  SelectAnswer,
  SendChat,
  SetReady,
  SetStake,
  StartGame,
} from './rooms.ts';

export * from './rooms.ts';

/** The WebSocket endpoint path, shared so client and server can't drift. */
export const SOCKET_PATH = '/ws';

export const HEALTH_PATH = '/api/health';

export const HealthResponse = z.object({
  ok: z.literal(true),
  serverTime: z.number(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

/** First message on every connection. `serverTime` seeds the clock offset (D-07). */
export const Welcome = z.object({
  t: z.literal('welcome'),
  serverTime: z.number(),
});

export const ServerMessage = z.discriminatedUnion('t', [
  Welcome,
  Joined,
  RoomChanged,
  JoinRefused,
  RoomRemoved,
  Kicked,
]);
export type ServerMessage = z.infer<typeof ServerMessage>;

/** What a client may ask for. Everything arriving from a browser is checked against this
 *  before anything acts on it. */
export const ClientMessage = z.discriminatedUnion('t', [
  JoinRoom,
  LeaveRoom,
  StartGame,
  RemoveRoom,
  KickSeat,
  SetReady,
  SendChat,
  PickQuestion,
  ChooseAnswerer,
  PlaceBid,
  PassBid,
  SetStake,
  ArmBuzzers,
  Buzz,
  JudgeAnswer,
  SelectAnswer,
  JudgeSeat,
  ContinueGame,
  GiveUp,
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
