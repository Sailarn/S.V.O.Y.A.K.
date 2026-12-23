import { playerIdOf } from '../rooms/members.ts';
import type { RoomRecord } from '../rooms/room.ts';
import { everyRoom } from '../rooms/store.ts';
import { type Screen, sinceLast } from './sockets.ts';
import { newTaps } from './taps.ts';
import type { RoomLogs } from './writer.ts';

/** How often the feed is copied into the log, for the game's own timeline. */
const FEED_EVERY_MS = 5_000;
/** How often each room's state and its screens' traffic are written down. */
const STATE_EVERY_MS = 30_000;

/** Where the game stands, in a few words: enough to place everything else in the log. */
function stateOf(room: RoomRecord): Record<string, unknown> {
  const game = room.game;
  const open = game?.open;
  return {
    phase: room.endedAt !== null ? 'ended' : room.startedAt === null ? 'lobby' : 'playing',
    round: game ? game.roundIndex + 1 : null,
    paused: game?.pausedSince != null,
    show: game?.show?.step ?? null,
    question: open
      ? {
          kind: open.kind,
          theme: open.themeIndex,
          question: open.questionIndex,
          step: open.step,
          armed: open.race !== null,
          winner: open.race?.winnerSeat ?? null,
          writing: open.answerDeadline !== null && open.allAnswer !== undefined,
          revealed: open.reveal !== null,
        }
      : null,
    members: room.members.map((member) => ({
      player: playerIdOf(member),
      name: member.name,
      role: member.role,
      seat: member.seat,
      connected: member.connected,
    })),
  };
}

/** Keeps every room someone is in written down (D-137): its feed as it grows — what
 *  happened, in the game's own words — each judged tap on a picture with how far it was
 *  off, and, every half minute, its state and how much
 *  each of its screens sent and received. Lines from before the log started are left to
 *  the room's own file. Hands back what stops it. */
export function watchRooms(screens: Set<Screen>, logs: RoomLogs): () => void {
  const startedAt = Date.now();
  const feedSeen = new Map<string, Set<string>>();
  const tapsSeen = new Map<string, Set<string>>();

  const activeRooms = (): RoomRecord[] => {
    const ids = new Set([...screens].map((screen) => screen.roomId));
    return everyRoom().filter((room) => ids.has(room.roomId));
  };

  const copyFeed = () => {
    try {
      for (const room of activeRooms()) {
        const seen = feedSeen.get(room.roomId) ?? new Set<string>();
        feedSeen.set(room.roomId, seen);
        for (const entry of room.feed ?? []) {
          if (seen.has(entry.id) || entry.at < startedAt) continue;
          seen.add(entry.id);
          logs.note(room.roomId, { kind: 'feed', entry });
        }
        const taps = tapsSeen.get(room.roomId) ?? new Set<string>();
        tapsSeen.set(room.roomId, taps);
        for (const tap of newTaps(room, taps)) logs.note(room.roomId, { kind: 'tap', ...tap });
      }
    } catch {
      // The log never gets in the game's way.
    }
  };

  const writeState = () => {
    try {
      for (const room of activeRooms()) {
        const traffic = [...screens]
          .filter((screen) => screen.roomId === room.roomId)
          .map((screen) => ({ screen: screen.id, ...screen.whoNow(), ...sinceLast(screen) }));
        logs.note(room.roomId, { kind: 'state', ...stateOf(room), traffic });
      }
    } catch {
      // As above.
    }
  };

  const feedTimer = setInterval(copyFeed, FEED_EVERY_MS);
  const stateTimer = setInterval(writeState, STATE_EVERY_MS);
  feedTimer.unref();
  stateTimer.unref();
  return () => {
    clearInterval(feedTimer);
    clearInterval(stateTimer);
  };
}
