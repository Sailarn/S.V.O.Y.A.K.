import {
  type ControlChoice,
  type ControlUse,
  controlAllowed,
  controlMessage,
  cuePlayed,
  type FromModule,
  mediaPlayed,
  readFromModule,
} from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { noteQuestion } from '../questionLines.ts';
import { note, type RoomRecord, seatName, takenSeats } from '../room.ts';
import { liveModule, moveTimer, toBrain } from './moduleClock.ts';
import { proposeResult } from './moduleResult.ts';
import { commit, nameOf, type Presence, seatOf, senderOf } from './session.ts';

// A module cell in a live room (D-153, D-155). The host's copy is the brain: what it decides
// arrives here (`module_out`) and is kept with the room, so a reload resumes it; the server
// carries the views to every screen, checks every use of the game's controls before the brain
// hears of it, runs the timers (`moduleClock.ts`) and the buzzer, and turns the brain's
// result into a proposal the host accepts or declines (`moduleResult.ts`).

export { handleModuleEnd, handleModuleSettle } from './moduleResult.ts';

/** Who the brain hears a use or a tap from: the host, or a player by seat. */
function senderFor(room: RoomRecord, presence: Presence): ControlUse['from'] {
  return presence.role === 'host'
    ? { role: 'host', seat: null }
    : { role: 'player', seat: seatOf(room, presence) };
}

/** The brain's word: its state, its views, the game's controls, a timer, the buzzer, its
 *  result. Host only, and only while the module plays. */
/** What a paused module's brain may still send (D-184): its state, and a pause screen of its
 *  own from `onPause`. Its timers, buzzer, media, controls and result wait for the game. */
const SENT_WHILE_PAUSED: ReadonlySet<FromModule['t']> = new Set(['save', 'show']);

export function handleModuleOut(socket: WebSocket, raw: unknown): void {
  const sender = senderOf(socket, 'host');
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  const message = readFromModule(raw);
  if (!room || !module || !message || module.proposal) return;
  if (room.game?.pausedSince != null && !SENT_WHILE_PAUSED.has(message.t)) return;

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
      // A seat the module races again after its whole pass is back in the cell.
      module.passedAll = module.passedAll?.filter((seat) => !module.race?.includes(seat)) ?? [];
      break;
    case 'media': {
      const media = mediaPlayed(message, Date.now());
      if (media) module.media = media;
      else delete module.media;
      break;
    }
    case 'cue': {
      const cue = cuePlayed(message, Date.now());
      if (cue) module.cue = cue;
      break;
    }
    case 'finish':
      void proposeResult(room, module, message);
      return;
    default:
      // `ready`, `input`, `error`: nothing for the server to keep.
      return;
  }
  commit(room);
}

/** A player or the host uses one of the game's controls — carried to the brain only when it
 *  has that control on for them (D-155). */
export function handleModuleUse(socket: WebSocket, use: ControlChoice): void {
  const sender = senderOf(socket);
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  if (!sender || !room || !module || module.proposal) return;
  const from = senderFor(room, sender.presence);
  if (sender.presence.role === 'watcher' || !controlAllowed(module.controls, from, use.control)) {
    return;
  }

  if (use.control === 'answer' && from.seat !== null && typeof use.value === 'string') {
    module.answers = { ...module.answers, [from.seat]: use.value };
  }
  if (use.control === 'passAll' && from.seat !== null) {
    module.passedAll = [...new Set([...(module.passedAll ?? []), from.seat])];
  }
  // A judged or passed answer is done with: the next one starts with nothing typed.
  const done = ['right', 'wrong', 'pass', 'passAll'];
  if (done.includes(use.control)) {
    module.answers = {};
  }
  // The room hears the verdict as on any question — the feed's line, and the wrong answer's
  // sound unless the module sounds its own; the points are the module's to give, with its result.
  const judged = module.controls.answering;
  if ((use.control === 'right' || use.control === 'wrong') && judged !== null) {
    const subject = seatName(room, judged) ?? `#${judged}`;
    const question = noteQuestion(room);
    note(room, {
      kind: 'event',
      who: nameOf(room, sender.presence),
      event: 'moduleJudged',
      ...(question ? { question } : {}),
      detail: {
        kind: 'moduleJudged',
        subject,
        outcome: use.control,
        ...(module.controls.verdictSound ? {} : { quiet: true }),
      },
    });
  }
  toBrain(room, controlMessage(module.controls, from, use));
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
  toBrain(room, { t: 'input', from: senderFor(room, sender.presence), data: message.data });
}
