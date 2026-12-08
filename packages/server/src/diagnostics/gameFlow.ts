import { watchCommits } from '../rooms/live/commitWatch.ts';
import type { RoomRecord } from '../rooms/room.ts';
import { clocksOf, flowOf } from './flow.ts';
import type { RoomLogs } from './writer.ts';

/** A clock's change between two saved states: a deadline set, moved, cleared before its time
 *  (stopped) or after it (ran out). */
export interface ClockChange {
  clock: string;
  event: 'started' | 'moved' | 'stopped' | 'ranOut';
  /** For a deadline started or moved: the milliseconds it gives. */
  leftMs?: number;
}

/** Clocks as server times, so a deadline that has not moved reads the same at every save. */
function absolute(room: RoomRecord, now: number): Record<string, number> {
  const clocks = clocksOf(room, now);
  return Object.fromEntries(
    Object.entries(clocks).map(([place, value]) => [
      place,
      place.endsWith('Deadline') ? value + now : value,
    ]),
  );
}

/** What happened to each clock from one saved state to the next. */
export function clockChanges(
  before: Record<string, number>,
  after: Record<string, number>,
  now: number,
): ClockChange[] {
  const changes: ClockChange[] = [];
  for (const [clock, value] of Object.entries(after)) {
    const left = clock.endsWith('Deadline') ? { leftMs: value - now } : {};
    if (before[clock] === undefined) changes.push({ clock, event: 'started', ...left });
    else if (before[clock] !== value) changes.push({ clock, event: 'moved', ...left });
  }
  for (const [clock, value] of Object.entries(before)) {
    if (after[clock] !== undefined) continue;
    const ranOut = clock.endsWith('Deadline') && value <= now;
    changes.push({ clock, event: ranOut ? 'ranOut' : 'stopped' });
  }
  return changes;
}

/** Follows every room's game save by save (D-207): a `flow` line each time where the game
 *  stands changes — a question opened, a step shown, the buzzers armed, the answer shown,
 *  a pause — with every clock as it was, and a `clock` line for each clock started, moved,
 *  stopped or run out. Hands back what stops it. */
export function followGameFlow(logs: RoomLogs): () => void {
  const lastFlow = new Map<string, string>();
  const lastClocks = new Map<string, Record<string, number>>();
  return watchCommits((room) => {
    const now = Date.now();
    const flow = flowOf(room);
    const flowJson = JSON.stringify(flow);
    if (lastFlow.get(room.roomId) !== flowJson) {
      lastFlow.set(room.roomId, flowJson);
      logs.note(room.roomId, { kind: 'flow', ...flow, clocks: clocksOf(room, now) });
    }
    const clocks = absolute(room, now);
    for (const change of clockChanges(lastClocks.get(room.roomId) ?? {}, clocks, now)) {
      logs.note(room.roomId, { kind: 'clock', ...change });
    }
    lastClocks.set(room.roomId, clocks);
  });
}
