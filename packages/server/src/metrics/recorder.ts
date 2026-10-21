import { freemem } from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import type { RoomRecord } from '../rooms/room.ts';
import { everyRoom } from '../rooms/store.ts';
import { noteGame, recordSample } from './history.ts';
import { machineSentBytes } from './network.ts';
import { takeSpend } from './perRoom.ts';

const MINUTE_MS = 60_000;
const BYTES_PER_MB = 1024 * 1024;
const NS_PER_MS = 1e6;
const MICROSECONDS_PER_MS = 1000;
const RESOLUTION_MS = 10;

/** A measured delay without the measuring timer's own tick, in whole ms. */
function waitedMs(nanoseconds: number): number {
  return Math.max(0, Math.round(nanoseconds / NS_PER_MS - RESOLUTION_MS));
}

function connectedIn(room: RoomRecord): number {
  return room.members.filter((member) => member.connected).length;
}

/** Writes every game's state and what it spent since the last minute (D-165). */
function recordGames(now: number): void {
  const spent = takeSpend();
  for (const room of everyRoom()) {
    noteGame(
      {
        roomId: room.roomId,
        pin: room.pin,
        name: room.name,
        packName: room.packName,
        createdAt: room.createdAt,
        startedAt: room.startedAt,
        endedAt: room.endedAt,
        roundsTotal: room.game?.rounds.length ?? 0,
        roundReached: room.game ? room.game.roundIndex + 1 : null,
        peakScreens: connectedIn(room),
        lastSeenAt: now,
      },
      spent.get(room.roomId) ?? { updates: 0, updateBytes: 0, mediaBytes: 0 },
    );
  }
}

/** Records the server once a minute into the history: a sample of how it is, and every game
 *  as it stands. Never throws into the game — a minute it cannot write is skipped. Returns
 *  what stops it, writing one last minute on the way. */
export function startRecorder(connections: () => number): () => void {
  const waits = monitorEventLoopDelay({ resolution: RESOLUTION_MS });
  waits.enable();
  let cpu = process.cpuUsage();
  let cpuAt = Date.now();
  let sent = machineSentBytes();

  const record = () => {
    try {
      const now = Date.now();
      const cpuNow = process.cpuUsage(cpu);
      const busyMs = (cpuNow.user + cpuNow.system) / MICROSECONDS_PER_MS;
      const sentNow = machineSentBytes();
      const rooms = everyRoom();
      recordSample({
        at: now,
        connections: connections(),
        rooms: rooms.length,
        occupied: rooms.filter((room) => connectedIn(room) > 0).length,
        playing: rooms.filter((room) => room.game !== null && room.endedAt === null).length,
        serverMb: Math.round(process.memoryUsage().rss / BYTES_PER_MB),
        freeMb: Math.round(freemem() / BYTES_PER_MB),
        cpuPercent: Math.round((busyMs / Math.max(1, now - cpuAt)) * 100),
        waitP99Ms: waitedMs(waits.percentile(99)),
        waitMaxMs: waitedMs(waits.max),
        // A lower count than last time is the machine having started again from zero.
        bytesOut: sentNow === null || sent === null ? null : Math.max(0, sentNow - sent),
      });
      recordGames(now);
      waits.reset();
      cpu = process.cpuUsage();
      cpuAt = now;
      sent = sentNow;
    } catch {
      // History is for reading later; the game goes on without it.
    }
  };

  const every = setInterval(record, MINUTE_MS);
  every.unref();
  return () => {
    clearInterval(every);
    record();
    waits.disable();
  };
}
