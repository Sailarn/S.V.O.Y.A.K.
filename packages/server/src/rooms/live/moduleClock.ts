import {
  type FromModule,
  type ModuleProposal,
  NO_MODULE_CONTROLS,
  type OpenModule,
  type ToModule,
} from '@svoyak/protocol';
import { movedTimer, timeLeft } from '../game/module.ts';
import type { RoomRecord } from '../room.ts';
import { forgetWithRoom } from '../store.ts';
import { commit, present, send } from './session.ts';

// A live module cell's clock (D-153, D-154): the timers its brain runs, and the game's pause
// that stops them. Kept in memory only — after a restart the brain's reload starts what it
// needs again. A timer that ran out stays in the cell at 0 (D-200): a brain that was away when
// it was told — a hidden tab, a reload — still finds it, and its screen tells it again.

/** The module timers running in each room, by name. */
const timerHandles = new Map<string, Map<string, ReturnType<typeof setTimeout>>>();
/** The timers a game pause stopped, by room — the ones to run on when it ends. */
const heldByPause = new Map<string, string[]>();
/** Whether each room's module was last told the game is paused. */
const pausedModules = new Map<string, boolean>();
forgetWithRoom(timerHandles, (handles) => {
  for (const handle of handles.values()) clearTimeout(handle);
});
forgetWithRoom(heldByPause);
forgetWithRoom(pausedModules);

/** The module the room is playing now: its cell open, neither announced nor answered yet. */
export function liveModule(room: RoomRecord): OpenModule | null {
  const open = room.game?.open;
  return open?.module && !open.reveal && !open.announcing ? open.module : null;
}

/** Tells the host's copy — the brain — something. */
export function toBrain(room: RoomRecord, message: ToModule): void {
  for (const [socket, presence] of present) {
    if (presence.roomId === room.roomId && presence.role === 'host') {
      send(socket, { t: 'module_in', message });
    }
  }
}

function clearTimers(roomId: string): void {
  for (const handle of timerHandles.get(roomId)?.values() ?? []) clearTimeout(handle);
  timerHandles.delete(roomId);
}

function cancelTimer(roomId: string, name: string): void {
  const handles = timerHandles.get(roomId);
  clearTimeout(handles?.get(name));
  handles?.delete(name);
}

/** The module is over with `proposal` for the host: nothing to use, open or play, and its
 *  timers stopped. */
export function endModule(room: RoomRecord, module: OpenModule, proposal: ModuleProposal): void {
  module.proposal = proposal;
  module.controls = NO_MODULE_CONTROLS;
  module.race = null;
  delete module.media;
  delete module.cue;
  clearTimers(room.roomId);
}

function scheduleTimer(room: RoomRecord, name: string, ms: number): void {
  const handles = timerHandles.get(room.roomId) ?? new Map();
  timerHandles.set(room.roomId, handles);
  clearTimeout(handles.get(name));
  const handle = setTimeout(() => {
    handles.delete(name);
    const module = liveModule(room);
    if (!module?.timers[name]) return;
    module.timers[name] = { remainingMs: 0, runningSince: null };
    toBrain(room, { t: 'timeUp', name });
    commit(room);
  }, ms);
  handle.unref?.();
  handles.set(name, handle);
}

/** The brain starts, pauses, resumes or stops one of its timers. */
export function moveTimer(
  room: RoomRecord,
  module: OpenModule,
  message: Extract<FromModule, { t: 'timer' }>,
): void {
  const moved = movedTimer(module.timers[message.name], {
    action: message.action,
    ms: message.ms ?? 0,
    now: Date.now(),
  });
  cancelTimer(room.roomId, message.name);
  if (!moved) {
    delete module.timers[message.name];
    return;
  }
  module.timers[message.name] = moved;
  if (moved.runningSince !== null) scheduleTimer(room, message.name, timeLeft(moved, Date.now()));
}

/** A game pause is a module's pause, always (D-154): its timers stop where they are and run
 *  on when the game does, and the brain is told either way. Called with every change to the
 *  room, as the game's own clocks are. */
export function syncModulePause(room: RoomRecord): void {
  const module = liveModule(room);
  const paused = room.game?.pausedSince != null;
  if (!module) {
    pausedModules.delete(room.roomId);
    return;
  }
  if ((pausedModules.get(room.roomId) ?? false) === paused) return;
  pausedModules.set(room.roomId, paused);

  const now = Date.now();
  const held: string[] = [];
  for (const [name, timer] of Object.entries(module.timers)) {
    if (paused && timer.runningSince !== null) {
      held.push(name);
      module.timers[name] = { remainingMs: timeLeft(timer, now), runningSince: null };
      cancelTimer(room.roomId, name);
    }
  }
  if (paused) heldByPause.set(room.roomId, held);
  // The media stands where the pause stopped it, and plays on from there.
  if (module.media) {
    const { media } = module;
    module.media = paused
      ? { ...media, pausedAt: now }
      : { ...media, startedAt: media.startedAt + (now - (media.pausedAt ?? now)), pausedAt: null };
  }
  // Only the timers the pause stopped run on: one the brain paused itself stays paused.
  if (!paused) {
    for (const name of heldByPause.get(room.roomId) ?? []) {
      const timer = module.timers[name];
      if (!timer) continue;
      module.timers[name] = { ...timer, runningSince: now };
      scheduleTimer(room, name, timer.remainingMs);
    }
    heldByPause.delete(room.roomId);
  }
  toBrain(room, { t: 'pause', paused });
}
