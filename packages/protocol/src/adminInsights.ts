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
}
