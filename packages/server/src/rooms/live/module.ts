import {
  type ControlUse,
  checkManifest,
  controlAllowed,
  type FromModule,
  mediaPlayed,
  NO_MODULE_CONTROLS,
  type OpenModule,
  readFromModule,
  resultProblem,
  type ToModule,
} from '@svoyak/protocol';
import { moduleFolder } from '@svoyak/siq';
import type { WebSocket } from 'ws';
import { readPackFile } from '../../packs/serve.ts';
import { movedTimer, timeLeft } from '../game/module.ts';
import { giveUpQuestion } from '../game/verdict.ts';
import { note, type RoomRecord, seatName, takenSeats } from '../room.ts';
import { addScore } from '../scores.ts';
import { commit, nameOf, packOf, present, seatOf, send, senderOf } from './session.ts';

// A module cell in a live room (D-153, D-155). The host's copy is the brain: what it decides
// arrives here (`module_out`) and is kept with the room, so a reload resumes it; the server
// carries the views to every screen, checks every use of the game's controls before the brain
// hears of it, runs the timers and the buzzer, and turns the brain's result into a proposal
// the host accepts or declines.

/** How long the brain has to finish after the host's «Завершити модуль» (§2). */
const END_MS = 3_000;
/** The most a seat may win or lose in a module cell, as a multiple of its price, for a module
 *  whose manifest can't be read: the most any manifest may say. */
const MAX_SCORE_TIMES_PRICE = 100;

/** The module timers running in each room, by name. Never persisted: after a restart the
 *  brain's reload starts what it needs again. */
const timerHandles = new Map<string, Map<string, ReturnType<typeof setTimeout>>>();
/** The 3-second wait after «Завершити модуль», by room. */
const endWatches = new Map<string, ReturnType<typeof setTimeout>>();

function liveModule(room: RoomRecord): OpenModule | null {
  const open = room.game?.open;
  return open?.module && !open.reveal && !open.announcing ? open.module : null;
}

/** Tells the host's copy — the brain — something. */
function toBrain(room: RoomRecord, message: ToModule): void {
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

function scheduleTimer(room: RoomRecord, name: string, ms: number): void {
  const handles = timerHandles.get(room.roomId) ?? new Map();
  timerHandles.set(room.roomId, handles);
  clearTimeout(handles.get(name));
  const handle = setTimeout(() => {
    handles.delete(name);
    const module = liveModule(room);
    if (!module?.timers[name]) return;
    delete module.timers[name];
    toBrain(room, { t: 'timeUp', name });
    commit(room);
  }, ms);
  handle.unref?.();
  handles.set(name, handle);
}

function moveTimer(room: RoomRecord, module: OpenModule, message: FromModule): void {
  if (message.t !== 'timer') return;
  const moved = movedTimer(module.timers[message.name], {
    action: message.action,
    ms: message.ms ?? 0,
    now: Date.now(),
  });
  const handles = timerHandles.get(room.roomId);
  clearTimeout(handles?.get(message.name));
  handles?.delete(message.name);
  if (!moved) {
    delete module.timers[message.name];
    return;
  }
  module.timers[message.name] = moved;
  if (moved.runningSince !== null) scheduleTimer(room, message.name, timeLeft(moved, Date.now()));
}

/** The brain's result, checked as «Тест модуля» checks it, becomes the host's proposal. */
function propose(
  room: RoomRecord,
  module: OpenModule,
  message: FromModule,
  maxScore: number,
): void {
  if (message.t !== 'finish' || module.proposal) return;
  const price = room.game?.open ? priceOf(room) : 0;
  const problem = resultProblem(message, { seats: [...takenSeats(room)], price, maxScore });
  const scores = problem
    ? []
    : message.scores.map(({ seat, delta, note }) => ({
        seat,
        delta,
        ...(note === undefined ? {} : { note }),
      }));
  module.proposal = { scores, summary: message.summary };
  module.controls = NO_MODULE_CONTROLS;
  module.race = null;
  delete module.media;
  clearTimers(room.roomId);
  clearTimeout(endWatches.get(room.roomId));
  endWatches.delete(room.roomId);
}

/** The module's own limit on a seat's score (its manifest's `limits.maxScore`), read from the
 *  pack. */
async function maxScoreOf(room: RoomRecord, ref: string): Promise<number> {
  const bytes = await readPackFile(room.packId, `${moduleFolder(ref)}module.json`);
  const checked = bytes ? checkManifest(bytes.toString('utf8')) : null;
  return checked?.ok ? checked.manifest.limits.maxScore : MAX_SCORE_TIMES_PRICE;
}

/** The brain's result, checked against its module's own limits, once they are read. */
async function proposeWithinLimits(
  room: RoomRecord,
  module: OpenModule,
  message: FromModule,
): Promise<void> {
  const maxScore = await maxScoreOf(room, module.ref);
  if (liveModule(room) !== module || module.proposal) return;
  propose(room, module, message, maxScore);
  commit(room);
}

/** The open cell's price on the board. */
function priceOf(room: RoomRecord): number {
  const game = room.game;
  const open = game?.open;
  if (!game || !open) return 0;
  return (
    game.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex]?.price ?? 0
  );
}

/** The brain's word: its state, its views, the game's controls, a timer, the buzzer, its
 *  result. Host only, and only while the module plays. */
export function handleModuleOut(socket: WebSocket, raw: unknown): void {
  const sender = senderOf(socket, 'host');
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  const message = readFromModule(raw);
  if (!room || !module || !message || module.proposal) return;

  switch (message.t) {
    case 'save':
      module.saved = message.state;
      break;
    case 'show':
      module.views = message.views;
      break;
    case 'controls':
      module.controls = message.controls;
      break;
    case 'timer':
      moveTimer(room, module, message);
      break;
    case 'race':
      module.race = message.action === 'open' ? (message.seats ?? [...takenSeats(room)]) : null;
      break;
    case 'media': {
      const media = mediaPlayed(message, Date.now());
      if (media) module.media = media;
      else delete module.media;
      break;
    }
    case 'finish':
      void proposeWithinLimits(room, module, message);
      return;
    default:
      // `ready`, `input`: nothing for the server to keep.
      return;
  }
  commit(room);
}

/** A player or the host uses one of the game's controls — carried to the brain only when it
 *  has that control on for them (D-155). */
export function handleModuleUse(
  socket: WebSocket,
  use: { control: ControlUse['control']; value?: string | number | undefined },
): void {
  const sender = senderOf(socket);
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  if (!sender || !room || !module || module.proposal) return;
  const from: ControlUse['from'] =
    sender.presence.role === 'host'
      ? { role: 'host', seat: null }
      : { role: 'player', seat: seatOf(room, sender.presence) };
  if (sender.presence.role === 'watcher' || !controlAllowed(module.controls, from, use.control)) {
    return;
  }

  if (use.control === 'answer' && from.seat !== null && typeof use.value === 'string') {
    module.answers = { ...module.answers, [from.seat]: use.value };
  }
  // A judged or passed answer is done with: the next one starts with nothing typed.
  if (use.control === 'right' || use.control === 'wrong' || use.control === 'pass') {
    module.answers = {};
  }
  toBrain(room, {
    t: 'control',
    from,
    control: use.control,
    ...(use.value === undefined ? {} : { value: use.value }),
  });
  commit(room);
}

/** A player's press of the game's buzzer: the first press of a seat the race is open for
 *  wins, and the brain is told who. */
export function handleModulePress(socket: WebSocket): void {
  const sender = senderOf(socket, 'player');
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  const seat = sender ? seatOf(sender.room, sender.presence) : null;
  if (!room || !module || seat === null || !module.race?.includes(seat)) return;

  module.race = null;
  toBrain(room, { t: 'race', open: false, winner: seat });
  commit(room);
}

/** A tap inside the stage, carried to the brain as it is. */
export function handleModuleInput(socket: WebSocket, data: unknown): void {
  const sender = senderOf(socket);
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  if (!sender || !room || !module || sender.presence.role === 'watcher') return;
  const message = readFromModule({ t: 'input', data });
  if (message?.t !== 'input') return;
  const from: ControlUse['from'] =
    sender.presence.role === 'host'
      ? { role: 'host', seat: null }
      : { role: 'player', seat: seatOf(room, sender.presence) };
  toBrain(room, { t: 'input', from, data: message.data });
}

/** The host's «Завершити модуль»: the brain is asked to finish; one that doesn't within
 *  3 seconds ends with nothing proposed, and the host scores by hand. */
export function handleModuleEnd(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  if (!room || !module || module.proposal || endWatches.has(room.roomId)) return;

  toBrain(room, { t: 'endRequested' });
  const watch = setTimeout(() => {
    endWatches.delete(room.roomId);
    const still = liveModule(room);
    if (!still || still.proposal) return;
    still.proposal = { scores: [], summary: '' };
    still.controls = NO_MODULE_CONTROLS;
    still.race = null;
    delete still.media;
    clearTimers(room.roomId);
    commit(room);
  }, END_MS);
  watch.unref?.();
  endWatches.set(room.roomId, watch);
}

/** The host accepts the module's proposal — the scores move, the feed says so — or declines
 *  it; either way the cell is spent and the answer shown, for «Далі» to go back to the
 *  board. */
export async function handleModuleSettle(socket: WebSocket, accept: boolean): Promise<void> {
  const sender = senderOf(socket, 'host');
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  if (!sender || !room?.game || !module?.proposal) return;
  const pack = await packOf(room);
  if (!pack || !room.game || liveModule(room) !== module) return;

  const who = nameOf(room, sender.presence);
  if (accept) {
    for (const { seat, delta } of module.proposal.scores) {
      const subject = seatName(room, seat) ?? '';
      const from = room.scores[seat] ?? 0;
      addScore(room, seat, delta);
      note(room, {
        kind: 'event',
        who,
        event: 'scoreChanged',
        detail: {
          kind: 'score',
          subject,
          from,
          to: from + delta,
          ...(module.proposal.summary ? { reason: module.proposal.summary } : {}),
        },
      });
    }
  }
  giveUpQuestion(room.game, pack);
  commit(room);
}

/** The timers a game pause stopped, by room — the ones to run on when it ends. */
const heldByPause = new Map<string, string[]>();
/** Whether each room's module was last told the game is paused. */
const pausedModules = new Map<string, boolean>();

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
      clearTimeout(timerHandles.get(room.roomId)?.get(name));
      timerHandles.get(room.roomId)?.delete(name);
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
