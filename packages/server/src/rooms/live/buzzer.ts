import { type GameRules, questionClocks } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { startFloorClock } from '../game/handover.ts';
import { clockNow } from '../game/pause.ts';
import { noteLatePress, recordPresses } from '../game/presses.ts';
import {
  armBuzzers,
  clampBuzz,
  drawOneBuzz,
  isFalseStartLocked,
  isOut,
  lockFalseStart,
  passQuestion,
  resolveRace,
} from '../game/race.ts';
import type { GameRecord } from '../game/record.ts';
import { giveUpQuestion } from '../game/verdict.ts';
import { openWriting } from '../game/writing.ts';
import { type RoomRecord, takenSeats } from '../room.ts';
import { forgetWithRoom } from '../store.ts';
import { commit, packOf, seatOf, senderOf } from './session.ts';

/** How each buzzer mode settles a race: how long after the first press it collects, and
 *  which of the collected buzzes go on to `resolveRace`. */
const RACE_MODES: Record<
  NonNullable<GameRules['buzzerMode']>,
  {
    windowMs: number;
    settle: (game: GameRecord, buzzes: Map<number, number>) => Map<number, number>;
  }
> = {
  // ~200–300 ms is D-07's starting guess for the fairness window (Q-06, still open — whether
  // it should adapt to observed latency spread is untested). The middle of that range, until
  // real phones on cellular say otherwise. The earliest press then wins.
  first: { windowMs: 250, settle: (_game, buzzes) => buzzes },
  // SIGame's own window for a random race (`ButtonsAcceptInterval`, 300 ms): who pressed
  // within it of the first press is in the draw (D-152).
  random: { windowMs: 300, settle: drawOneBuzz },
};

function raceModeOf(room: RoomRecord) {
  return RACE_MODES[room.rules.buzzerMode ?? 'first'];
}

/** Buzzes collected during the open window, by room, while the race is live. Never
 *  persisted: a race armed before a restart simply starts collecting again on its first
 *  press after it. */
const pendingBuzzes = new Map<string, Map<number, number>>();
forgetWithRoom(pendingBuzzes);

/** The buzzes of the room's live race, collected from nothing when the race was armed before
 *  the server last started — otherwise every press on it would go unheard. */
function buzzesOf(roomId: string): Map<number, number> {
  const buzzes = pendingBuzzes.get(roomId) ?? new Map<number, number>();
  pendingBuzzes.set(roomId, buzzes);
  return buzzes;
}

/** Once the collection window closes, the earliest buzz wins — the same result for
 *  everyone, because it is the server's own record of it, not either phone's. Only for the
 *  race the window was opened for: one given up and armed again inside the window is not
 *  closed early by the old window. */
function closeRace(room: RoomRecord, buzzes: Map<number, number>): void {
  if (pendingBuzzes.get(room.roomId) !== buzzes) return;
  pendingBuzzes.delete(room.roomId);

  const open = room.game?.open;
  if (!room.game || !open) return;
  recordPresses(open, buzzes);
  const settled = raceModeOf(room).settle(room.game, buzzes);
  resolveRace(room.game, settled, questionClocks(open, room.rules).winnerSeconds);
  commit(room);
}

/** The host's explicit "go" (D-30) — buzzers open for the currently picked question, and
 *  stay open: nobody is racing yet, so there is nothing to time out. The ~250ms window only
 *  starts once somebody actually presses (`handleBuzz`) — starting it here instead was the
 *  bug that made the buzzer feel broken: a human's reaction time alone could outlast the
 *  window, so the race silently reset to unarmed before a real player ever got to press. */
export function handleArmBuzzers(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  if (sender) armFor(sender.room);
}

/** What the host's «Далі» does once the content is up — the race opened, everyone set
 *  writing, or a given floor's clock started — by the host's hand or the automatic game's
 *  (D-152). Says whether it did anything. */
export function armFor(room: RoomRecord): boolean {
  const game = room.game;
  if (!game) return false;

  const clocks = game.open ? questionClocks(game.open, room.rules) : room.rules;
  // An everyone-answers question has no race: the same «Далі» starts everyone writing; a
  // floor already given — a cat, an auction, a no-risk question — its answer clock (D-95).
  if (
    openWriting(game, clocks.answerSeconds, clockNow(game)) ||
    startFloorClock(game, clocks.answerSeconds, clockNow(game))
  ) {
    commit(room);
    return true;
  }
  if (!armBuzzers(game, clocks.thinkSeconds, clockNow(game))) return false;

  pendingBuzzes.set(room.roomId, new Map());
  commit(room);
  return true;
}

/** A seated player's press. Before the buzzers are armed it is a false start — locking
 *  that seat's button for a moment when the room plays with false starts (D-69), otherwise
 *  ignored; a press while that lock runs is ignored too.
 *  Once armed, the first press per seat is recorded, clamped against the plausible range;
 *  the very first press of the race is also what starts its ~250ms collection window, so
 *  every other seat gets the same real chance to be caught in it that the first press had. */
export function handleBuzz(socket: WebSocket, at: number): void {
  const sender = senderOf(socket, 'player');
  const game = sender?.room.game;
  if (!sender || !game?.open) return;

  const { room } = sender;
  const seat = seatOf(room, sender.presence);
  if (seat === null) return;

  const { open } = game;
  const now = Date.now();
  if (open.race === null) {
    const { falseStart, falseStartSeconds: seconds } = room.rules;
    if (falseStart && lockFalseStart(game, { seat, seconds, now })) commit(room);
    return;
  }

  // A seat out of the race — wrong, or passed — would only close it on nobody.
  if (isOut(open, seat)) return;
  // Too late to win: only its time is kept, for its card to show by how much it lost.
  if (open.race.winnerSeat !== null) {
    if (noteLatePress(open, seat, clampBuzz(open.race.openedAt, at, now))) commit(room);
    return;
  }
  // Still held by an early press: this one does not count either.
  if (isFalseStartLocked(open, seat, now)) return;

  const buzzes = buzzesOf(room.roomId);
  if (buzzes.has(seat)) return;

  buzzes.set(seat, clampBuzz(open.race.openedAt, at, now));
  if (buzzes.size === 1) setTimeout(() => closeRace(room, buzzes), raceModeOf(room).windowMs);
}

/** A seated player passes on the open question (D-82). Once that leaves nobody to try it,
 *  it ends the way the host giving up would: the answer shown, the cell spent, nobody
 *  scoring, the picker keeping the turn. */
export async function handlePassQuestion(socket: WebSocket): Promise<void> {
  const sender = senderOf(socket, 'player');
  const game = sender?.room.game;
  if (!sender || !game) return;

  const { room } = sender;
  const seat = seatOf(room, sender.presence);
  if (seat === null) return;
  const outcome = passQuestion(game, seat, [...takenSeats(room)]);
  if (outcome === null) return;
  if (outcome === 'nobodyLeft') {
    const pack = await packOf(room);
    if (pack && room.game) giveUpQuestion(room.game, pack);
  }
  commit(room);
}
