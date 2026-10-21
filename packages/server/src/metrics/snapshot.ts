import { statfsSync } from 'node:fs';
import { freemem, loadavg, totalmem, uptime } from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { phaseOf, type RoomRecord } from '../rooms/room.ts';
import { everyRoom } from '../rooms/store.ts';
import { dataDir } from '../storage/paths.ts';
import { type DayCounts, noteSentBytes, recentDays } from './days.ts';
import { type NotedError, recentErrors } from './errors.ts';
import { gameRow } from './history.ts';
import { machineSentBytes } from './network.ts';
import { pendingSpend } from './perRoom.ts';

const BYTES_PER_MB = 1024 * 1024;

let connectionsNow: () => number = () => 0;

/** Where the stats page learns how many connections are open right now. */
export function watchConnections(source: () => number): void {
  connectionsNow = source;
}

/** Everything the stats page shows (D-164), as of one moment. */
export interface Snapshot {
  at: number;
  serverStartedAt: number;
  machineUpSeconds: number;
  rooms: { total: number; occupied: number; playing: number };
  connections: number;
  memory: { serverMb: number; freeMb: number; totalMb: number };
  disk: { freeMb: number; totalMb: number } | null;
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

const serverStartedAt = Date.now();
const NS_PER_MS = 1e6;
/** How long the server keeps a message waiting while it is busy with something else — what
 *  it adds to everyone's round trip. Measured all the time, from the start. */
const RESOLUTION_MS = 10;
const eventLoop = monitorEventLoopDelay({ resolution: RESOLUTION_MS });
eventLoop.enable();

/** A measured delay without the measuring timer's own tick, in whole ms. */
function waitedMs(nanoseconds: number): number {
  return Math.max(0, Math.round(nanoseconds / NS_PER_MS - RESOLUTION_MS));
}

function megabytes(bytes: number): number {
  return Math.round(bytes / BYTES_PER_MB);
}

function diskOf(): Snapshot['disk'] {
  try {
    const disk = statfsSync(dataDir());
    return {
      freeMb: megabytes(disk.bavail * disk.bsize),
      totalMb: megabytes(disk.blocks * disk.bsize),
    };
  } catch {
    return null;
  }
}

/** Takes the network card's count first, so the month's traffic is up to the minute. */
function monthBytesOut(now: number): number | null {
  const sent = machineSentBytes();
  if (sent === null) return null;
  noteSentBytes(sent, now);
  const month = new Date(now).toISOString().slice(0, 7);
  return recentDays()
    .filter(({ day }) => day.startsWith(month))
    .reduce((sum, { counts }) => sum + counts.bytesOut, 0);
}

function megabytesOf(bytes: number): number {
  return Math.round((bytes / BYTES_PER_MB) * 10) / 10;
}

/** A game's cost: what the history has written, and what is counted since. */
function gameCost(room: RoomRecord): GameCost {
  const kept = gameRow(room.roomId);
  const pending = pendingSpend(room.roomId);
  const game = room.game;
  return {
    roomId: room.roomId,
    pin: room.pin,
    name: room.name,
    packName: room.packName,
    phase: phaseOf(room),
    round: game ? `${game.roundIndex + 1}/${game.rounds.length}` : null,
    screens: room.members.filter((member) => member.connected).length,
    stateKb: Math.round(JSON.stringify(room).length / 1024),
    updatesSent: (kept?.updates ?? 0) + pending.updates,
    updatesMb: megabytesOf((kept?.updateBytes ?? 0) + pending.updateBytes),
    mediaMb: megabytesOf((kept?.mediaBytes ?? 0) + pending.mediaBytes),
  };
}

export function snapshot(now = Date.now()): Snapshot {
  const rooms = everyRoom();
  return {
    at: now,
    serverStartedAt,
    machineUpSeconds: Math.round(uptime()),
    rooms: {
      total: rooms.length,
      occupied: rooms.filter((room) => room.members.some((member) => member.connected)).length,
      playing: rooms.filter((room) => room.game !== null && room.endedAt === null).length,
    },
    connections: connectionsNow(),
    memory: {
      serverMb: megabytes(process.memoryUsage().rss),
      freeMb: megabytes(freemem()),
      totalMb: megabytes(totalmem()),
    },
    disk: diskOf(),
    waiting: {
      p50Ms: waitedMs(eventLoop.percentile(50)),
      p99Ms: waitedMs(eventLoop.percentile(99)),
      maxMs: waitedMs(eventLoop.max),
    },
    load: loadavg().map((value) => Math.round(value * 100) / 100),
    monthBytesOut: monthBytesOut(now),
    games: rooms.map(gameCost),
    days: recentDays(),
    errors: recentErrors(),
  };
}
