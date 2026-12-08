/** What the owner's admin reads from the server (D-165): the live picture, the history,
 *  and one game's diagnostics. The server answers in these shapes; the admin app reads them. */

import type {
  Budget,
  Devices,
  LimitSetting,
  LiveConnection,
  People,
  Place,
  Places,
  RoomGone,
  Tally,
} from './adminInsights.ts';
import type { ServiceState } from './service.ts';

export * from './adminInsights.ts';

/** One day's counts, by the server's UTC clock. */
export interface DayCounts {
  roomsOpened: number;
  packsUploaded: number;
  /** Rooms, uploads and connections the limits turned away (D-163). */
  refused: number;
  peakConnections: number;
  peakRooms: number;
  /** Bytes the machine sent out — what the free 100 GB a month is measured in. */
  bytesOut: number;
}

export interface NotedError {
  at: number;
  message: string;
}

/** One minute of the server, as the dashboard charts it. */
export interface Sample {
  at: number;
  connections: number;
  rooms: number;
  occupied: number;
  playing: number;
  hosts: number;
  players: number;
  watchers: number;
  serverMb: number;
  freeMb: number;
  /** Of one core, over the minute. */
  cpuPercent: number;
  /** What the server kept messages waiting, over the minute. */
  waitP99Ms: number;
  waitMaxMs: number;
  /** Sent out by the machine over the minute; null where it can't be read. */
  bytesOut: number | null;
  /** Taken in over the minute; null where it can't be read, or before it was counted. */
  bytesIn: number | null;
}

/** A game as the history keeps it, past its room's deletion. */
export interface GameRow {
  roomId: string;
  pin: string;
  name: string;
  packName: string;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  roundsTotal: number;
  roundReached: number | null;
  peakScreens: number;
  peakPlayers: number;
  peakWatchers: number;
  updates: number;
  updateBytes: number;
  mediaBytes: number;
  lastSeenAt: number;
  /** How long the game stood paused by its host, and on its own (someone dropping off, the
   *  server pausing or restarting), in milliseconds. */
  pausedHostMs: number;
  pausedAutoMs: number;
  /** Set when the room is deleted: by its day running out, the host, or the owner. */
  goneAt: number | null;
  goneHow: RoomGone | null;
}

export interface ScreenSummary {
  name: string;
  role: string;
  seat: number | null;
  device: string;
  joins: number;
  drops: number;
  longestOfflineMs: number;
  roundTrip: { minMs: number; averageMs: number; maxMs: number } | null;
  media: { files: number; megabytes: number; unfinished: number; failed: number };
  slowestMediaMs: number;
  stalls: number;
}

export interface Problem {
  at: string;
  who: string;
  what: string;
}

export interface GameSummary {
  screens: ScreenSummary[];
  problems: Problem[];
  lines: number;
}

/** Everything the stats page shows (D-164), as of one moment. */
export interface Snapshot {
  at: number;
  serverStartedAt: number;
  machineUpSeconds: number;
  rooms: { total: number; occupied: number; playing: number };
  connections: number;
  people: People;
  devices: Devices;
  places: Places;
  /** Every connection open now, newest first. */
  live: LiveConnection[];
  /** The release running, as the deploy named it; null when run from a checkout. */
  release: string | null;
  service: ServiceState;
  budget: Budget;
  limits: LimitSetting[];
  memory: { serverMb: number; freeMb: number; totalMb: number };
  disk: { freeMb: number; totalMb: number } | null;
  /** The data folder's parts by bytes, largest first; null until first measured. */
  dataUse: Tally[] | null;
  /** How long the server has kept messages waiting since it started, in ms. */
  waiting: { p50Ms: number; p99Ms: number; maxMs: number };
  /** The machine's load over 1, 5 and 15 minutes; 1.0 is one CPU kept busy. */
  load: number[];
  /** Sent out this calendar month (UTC); null where the machine's count can't be read. */
  monthBytesOut: number | null;
  /** Every room, what it holds and what it has cost since the server started. */
  games: GameCost[];
  days: Array<{ day: string; counts: DayCounts }>;
  errors: { total: number; latest: NotedError[] };
}

/** One room on the stats page: how far it is, who is in, and what it costs. */
export interface GameCost {
  roomId: string;
  pin: string;
  name: string;
  packName: string;
  phase: string;
  /** "2/4": the round on, of the pack's rounds; null before the game starts. */
  round: string | null;
  screens: number;
  /** The room as the server holds and saves it — its share of memory and disk. */
  stateKb: number;
  updatesSent: number;
  updatesMb: number;
  /** Media served to the game's screens — a pack two games share is split between them. */
  mediaMb: number;
}

/** `/api/admin/games`: the games on the server now, and every game the history keeps. */
export interface AdminGames {
  live: GameCost[];
  played: GameRow[];
}

/** `/api/admin/games/<room>`: a game from the history, whether it is still on the server,
 *  and its diagnostics read back. */
export interface AdminGameDetail {
  game: GameRow | null;
  live: boolean;
  /** Every place its screens came from. */
  places: Place[];
  log: GameSummary | null;
}
