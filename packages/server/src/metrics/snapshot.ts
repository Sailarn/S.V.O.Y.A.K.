import { statfsSync } from 'node:fs';
import { freemem, loadavg, totalmem, uptime } from 'node:os';
import { everyRoom } from '../rooms/store.ts';
import { dataDir } from '../storage/paths.ts';
import { type DayCounts, noteSentBytes, recentDays } from './days.ts';
import { type NotedError, recentErrors } from './errors.ts';
import { machineSentBytes } from './network.ts';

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
  /** The machine's load over 1, 5 and 15 minutes; 1.0 is one CPU kept busy. */
  load: number[];
  /** Sent out this calendar month (UTC); null where the machine's count can't be read. */
  monthBytesOut: number | null;
  days: Array<{ day: string; counts: DayCounts }>;
  errors: { total: number; latest: NotedError[] };
}

const serverStartedAt = Date.now();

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
    load: loadavg().map((value) => Math.round(value * 100) / 100),
    monthBytesOut: monthBytesOut(now),
    days: recentDays(),
    errors: recentErrors(),
  };
}
