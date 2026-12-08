import { freemem } from 'node:os';
import { checkTrafficBrake } from '../control/service.ts';
import { pausedTotalsAt } from '../rooms/game/pauseTotals.ts';
import type { RoomRecord } from '../rooms/room.ts';
import { everyRoom } from '../rooms/store.ts';
import { monthBytesSent } from './days.ts';
import { noteGame } from './gameHistory.ts';
import { MINUTE_MS, megabytes, startWaitMonitor, waitedMs } from './measures.ts';
import { machineReceivedBytes, machineSentBytes } from './network.ts';
import { connectedByRole, peopleNow } from './people.ts';
import { takeSpend } from './perRoom.ts';
import { noteGamePlaces } from './placeHistory.ts';
import { recordSample } from './samples.ts';
import { placesIn } from './visitors.ts';

const MICROSECONDS_PER_MS = 1000;
const NOTHING_SPENT = { updates: 0, updateBytes: 0, mediaBytes: 0 };
const NOT_PAUSED = { host: 0, auto: 0 };

function connectedIn(room: RoomRecord): number {
  return room.members.filter((member) => member.connected).length;
}

/** Writes every game's state and what it spent since the last minute (D-165). */
function recordGames(now: number): void {
  const spent = takeSpend();
  for (const room of everyRoom()) {
    const byRole = connectedByRole(room);
    const paused = room.game ? pausedTotalsAt(room.game, now) : NOT_PAUSED;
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
        peakPlayers: byRole.player,
        peakWatchers: byRole.watcher,
        lastSeenAt: now,
        pausedHostMs: paused.host,
        pausedAutoMs: paused.auto,
      },
      spent.get(room.roomId) ?? NOTHING_SPENT,
    );
    noteGamePlaces(room.roomId, placesIn(room.roomId));
  }
}

/** Records the server once a minute into the history: a sample of how it is, and every game
 *  as it stands. Never throws into the game — a minute it cannot write is skipped. Returns
 *  what stops it, writing one last minute on the way. */
export function startRecorder(connections: () => number): () => void {
  const waits = startWaitMonitor();
  let cpu = process.cpuUsage();
  let cpuAt = Date.now();
  let sent = machineSentBytes();
  let received = machineReceivedBytes();

  const record = () => {
    try {
      const now = Date.now();
      const cpuNow = process.cpuUsage(cpu);
      const busyMs = (cpuNow.user + cpuNow.system) / MICROSECONDS_PER_MS;
      const sentNow = machineSentBytes();
      const receivedNow = machineReceivedBytes();
      const rooms = everyRoom();
      const open = connections();
      const people = peopleNow(rooms, open);
      recordSample({
        at: now,
        connections: open,
        rooms: rooms.length,
        occupied: rooms.filter((room) => connectedIn(room) > 0).length,
        playing: rooms.filter((room) => room.game !== null && room.endedAt === null).length,
        hosts: people.hosts,
        players: people.players,
        watchers: people.watchers,
        serverMb: megabytes(process.memoryUsage().rss),
        freeMb: megabytes(freemem()),
        cpuPercent: Math.round((busyMs / Math.max(1, now - cpuAt)) * 100),
        waitP99Ms: waitedMs(waits.percentile(99)),
        waitMaxMs: waitedMs(waits.max),
        // A lower count than last time is the machine having started again from zero.
        bytesOut: sentNow === null || sent === null ? null : Math.max(0, sentNow - sent),
        bytesIn:
          receivedNow === null || received === null ? null : Math.max(0, receivedNow - received),
      });
      recordGames(now);
      checkTrafficBrake(monthBytesSent(now));
      waits.reset();
      cpu = process.cpuUsage();
      cpuAt = now;
      sent = sentNow;
      received = receivedNow;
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
