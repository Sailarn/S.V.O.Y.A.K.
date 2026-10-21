import { statfsSync } from 'node:fs';
import { freemem, loadavg, totalmem, uptime } from 'node:os';
import type { GameCost, Snapshot } from '@svoyak/protocol';
import { runningRelease } from '../monitoring/release.ts';
import { phaseOf, type RoomRecord } from '../rooms/room.ts';
import { everyRoom } from '../rooms/store.ts';
import { dataDir } from '../storage/paths.ts';
import { noteSentBytes, recentDays } from './days.ts';
import { devicesNow } from './devices.ts';
import { recentErrors } from './errors.ts';
import { gameRow } from './gameHistory.ts';
import { megabytes, startWaitMonitor, tenthsOfMegabytes, waitedMs } from './measures.ts';
import { machineSentBytes } from './network.ts';
import { peopleNow } from './people.ts';
import { pendingSpend } from './perRoom.ts';

let connectionsNow: () => number = () => 0;

/** Where the stats page learns how many connections are open right now. */
export function watchConnections(source: () => number): void {
  connectionsNow = source;
}

const serverStartedAt = Date.now();
/** The server's delay since it started (D-164). */
const eventLoop = startWaitMonitor();
/** Read once: a running process never changes release. */
const release = runningRelease();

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
    updatesMb: tenthsOfMegabytes((kept?.updateBytes ?? 0) + pending.updateBytes),
    mediaMb: tenthsOfMegabytes((kept?.mediaBytes ?? 0) + pending.mediaBytes),
  };
}

export function snapshot(now = Date.now()): Snapshot {
  const rooms = everyRoom();
  const connections = connectionsNow();
  return {
    at: now,
    serverStartedAt,
    machineUpSeconds: Math.round(uptime()),
    rooms: {
      total: rooms.length,
      occupied: rooms.filter((room) => room.members.some((member) => member.connected)).length,
      playing: rooms.filter((room) => room.game !== null && room.endedAt === null).length,
    },
    connections,
    people: peopleNow(rooms, connections),
    devices: devicesNow(),
    release,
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
