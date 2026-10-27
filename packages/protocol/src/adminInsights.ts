import type { Role } from './rooms.ts';

/** The admin's addresses, and what it reads besides the live picture (D-165): who is on and
 *  from what, and how a span of time went — games played, finished, the packs people chose. */

export const ADMIN_API_PATH = '/api/admin';

/** Every address under `ADMIN_API_PATH`; a game's own are `games/<room>` and
 *  `games/<room>/close`. */
export const AdminEndpoint = {
  login: 'login',
  logout: 'logout',
  me: 'me',
  overview: 'overview',
  history: 'history',
  summary: 'summary',
  games: 'games',
  closeEmpty: 'games/close-empty',
  /** POST `{ mode }`: open the server, stop new games, or pause everything (D-169). */
  control: 'control',
  /** POST `{ gb }`: the traffic brake's level; 0 switches it off. */
  brake: 'control/brake',
  months: 'months',
  /** The minute history as CSV, for `?range=`. */
  exportSamples: 'export/samples.csv',
  /** Every game the history keeps, as CSV. */
  exportGames: 'export/games.csv',
  sigame: 'sigame',
} as const;

export const HISTORY_RANGES = ['hour', 'day', 'week', 'month'] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number];

/** Why a room was deleted: its host closed it, its day ran out, or the owner closed it. */
export const RoomGone = { host: 'host', expired: 'expired', owner: 'owner' } as const;
export type RoomGone = (typeof RoomGone)[keyof typeof RoomGone];

/** The screens connected now, by what they are in a game. `elsewhere` are on the server
 *  but in no game: the home screen, a lobby being joined, the editor. */
export interface People {
  hosts: number;
  players: number;
  watchers: number;
  elsewhere: number;
}

export interface Tally {
  name: string;
  count: number;
}

/** Screens by system ("iPhone", "Windows") and by browser. */
export interface Devices {
  systems: Tally[];
  browsers: Tally[];
}

export interface PackTally {
  name: string;
  games: number;
  finished: number;
}

/** `/api/admin/summary?range=…`: how the span went. Games count from when they started. */
export interface PeriodSummary {
  /** Rooms opened, whether or not a game began in them. */
  opened: number;
  started: number;
  finished: number;
  /** Of the finished games; null while there are none. */
  averageMinutes: number | null;
  /** The most players a game had at once, averaged over the games started. */
  averagePlayers: number | null;
  /** The packs most played, most first. */
  packs: PackTally[];
  /** Connections made over the span — a reconnect counts again. */
  devices: Devices;
  places: Places;
}

/** What the hosting allows and costs (D-169): the month's traffic against the free part, at
 *  this pace to the month's end, and what past it would cost. */
export interface Budget {
  freeTrafficGb: number;
  /** USD per GB past the free part. */
  pricePerGb: number;
  /** Null where the machine's count can't be read. */
  monthBytesOut: number | null;
  /** This month's traffic so far, carried on at its pace to the month's end. */
  projectedBytesOut: number | null;
  /** USD for the projected traffic past the free part. */
  projectedCost: number | null;
  /** The traffic brake's level in GB; 0 is off. */
  brakeGb: number;
  /** When the hosting's free year ends (ISO date), when the owner has set it. */
  freeUntil: string | null;
}

/** One of the server's limits (D-163) as set; null when switched off. */
export interface LimitSetting {
  name: string;
  value: number | null;
}

/** Where a connection comes from, as the place table has it (D-170). Region and city may be
 *  empty where the table knows only the country. */
export interface Place {
  /** ISO 3166 code, "UA". */
  country: string;
  region: string;
  city: string;
}

/** Connections by country and by city ("Kyiv, UA"). */
export interface Places {
  countries: Tally[];
  cities: Tally[];
}

/** One connection open now, as the admin lists it (D-170): where from, on what, and in
 *  which game as whom. The address is shown live and never kept. */
export interface LiveConnection {
  address: string;
  place: Place | null;
  system: string;
  browser: string;
  since: number;
  roomId: string | null;
  role: Role | null;
  name: string | null;
}

/** One month of the server (D-169), for weighing a host: what went out and in, the busiest
 *  moments, how hard the machine worked, and the games. */
export interface MonthSummary {
  /** "2026-10". */
  month: string;
  bytesOut: number;
  /** Null before traffic in was counted. */
  bytesIn: number | null;
  peakConnections: number;
  peakPeople: number;
  peakGames: number;
  averageCpuPercent: number | null;
  peakCpuPercent: number;
  peakMemoryMb: number;
  leastFreeMemoryMb: number | null;
  worstWaitMs: number;
  roomsOpened: number;
  gamesStarted: number;
  gamesFinished: number;
  refused: number;
  /** Minutes the history holds for the month: how much of it the figures cover. */
  minutesRecorded: number;
}

/** SIGame's own day, from its public statistics, beside ours (D-171). */
export interface SigameDay {
  /** "2026-10-21", UTC. */
  day: string;
  games: number;
  averageMinutes: number | null;
  /** Games started on our server that day. */
  ours: number;
}

/** `/api/admin/sigame`: SIGame's last two weeks and its packs played most this week. */
export interface SigameStats {
  days: SigameDay[];
  packs: Tally[];
  /** When it was last fetched; null until the first answer. */
  fetchedAt: number | null;
}
