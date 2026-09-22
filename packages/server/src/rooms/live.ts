import type { GameRules, JoinRoom, Role, ServerMessage } from '@svoyak/protocol';
import type { Pack, QuestionKind } from '@svoyak/siq';
import type { WebSocket } from 'ws';
import { readPack } from '../packs/serve.ts';
import {
  armBuzzers,
  chooseAnswerer,
  clampBuzz,
  closeQuestion,
  gameEnded,
  giveUpQuestion,
  judgeAnswer,
  judgeSeatAnswer,
  lockOutFalseStart,
  passBid,
  pickQuestion,
  placeBid,
  resolveRace,
  selectAnswer,
  setStake,
} from './game.ts';
import {
  addScore,
  beginPlay,
  freeRoles,
  holderOf,
  note,
  type RoomRecord,
  startGame,
  takenSeats,
  viewOf,
} from './room.ts';
import { admit, forget, markAway, remember, removeRoom, roomById, say, setReady } from './store.ts';

/** Who is on the other end of a socket, once they have been let in. */
interface Presence {
  roomId: string;
  token: string;
  role: Role;
}

const present = new Map<WebSocket, Presence>();

/** ~200–300 ms is D-07's starting guess for the fairness window (Q-06, still open —
 *  whether it should adapt to observed latency spread is untested). The middle of that
 *  range, until real phones on cellular say otherwise. */
const BUZZ_COLLECTION_WINDOW_MS = 250;

/** Buzzes collected during the open window, by room, while the race is live. Never
 *  persisted: a race that outlives a server restart is a vanishingly rare edge, and
 *  failing it safe (nobody wins, the host re-arms) costs nothing. */
const pendingBuzzes = new Map<string, Map<number, number>>();

function send(socket: WebSocket, message: ServerMessage): void {
  socket.send(JSON.stringify(message));
}

/** Everyone in a room sees the same room, so a change is told to all of them at once. */
export function broadcast(room: RoomRecord): void {
  const message: ServerMessage = { t: 'room', room: viewOf(room) };
  const payload = JSON.stringify(message);
  for (const [socket, presence] of present) {
    if (presence.roomId === room.roomId) socket.send(payload);
  }
}

function mayTakeRole(room: RoomRecord, role: Role): boolean {
  return freeRoles(room).includes(role);
}

export function handleJoin(socket: WebSocket, request: JoinRoom): void {
  // One socket is one person. A second join on the same socket replaces the first rather
  // than quietly taking another seat.
  const already = present.get(socket);
  if (already) {
    const previous = roomById(already.roomId);
    present.delete(socket);
    if (previous) {
      forget(previous, already.token, null);
      broadcast(previous);
    }
  }

  const room = roomById(request.roomId);
  if (!room) {
    send(socket, { t: 'join_refused', reason: 'no_such_room' });
    return;
  }
  if (room.endedAt !== null) {
    send(socket, { t: 'join_refused', reason: 'ended' });
    return;
  }

  const previously = request.token
    ? room.members.find((member) => member.token === request.token)
    : undefined;
  // Coming back to the same role is a return; asking for a different one is a new request.
  const returning = previously?.role === request.role;
  // The code is a player's way in, and knowing it is enough on its own (D-41).
  const knowsPin = request.pin === room.pin && request.role === 'player';

  // A host who was away comes back to an empty chair, but not to one somebody else is
  // sitting in by now: two hosts at once is not a thing that can be true.
  const host = holderOf(room, 'host');
  const hostTakenByAnother =
    request.role === 'host' && host !== undefined && host.token !== request.token;

  // Whether the role is free is asked first, so somebody told "wrong password" really did
  // get the password wrong.
  if ((!returning || hostTakenByAnother) && !mayTakeRole(room, request.role)) {
    send(socket, {
      t: 'join_refused',
      reason: request.role === 'player' ? 'room_full' : 'role_taken',
    });
    return;
  }

  // A password is asked of everyone who comes by link or list, every time — the person
  // who set it included. Nothing about having created the room gets past it, and the code
  // is the one exception, for a seat.
  //
  // Coming back is not coming in: a phone that locked, a browser that was swapped away
  // and reloaded, still holds its place here — the token proves it and the place is still
  // in the room. Leaving or being sent out takes the place away, and then the password is
  // asked again like anybody else's first visit.
  if (room.password !== '' && !returning && !knowsPin && request.password !== room.password) {
    send(socket, { t: 'join_refused', reason: 'wrong_password' });
    return;
  }

  const admission = admit(room, request.role, {
    name: request.name,
    pic: request.pic,
    // The old place is only reclaimed when the role is the same one.
    ...(returning && request.token !== undefined ? { token: request.token } : {}),
  });
  if (!admission) {
    send(socket, { t: 'join_refused', reason: 'room_full' });
    return;
  }

  present.set(socket, {
    roomId: room.roomId,
    token: admission.member.token,
    role: admission.member.role,
  });

  send(socket, {
    t: 'joined',
    role: admission.member.role,
    seat: admission.member.seat,
    token: admission.member.token,
    room: viewOf(room),
  });
  broadcast(room);
}

/** Only the host starts the game, whoever else asks, and only once — a second `start`
 *  while the pack is still being read is a no-op rather than a second attempt. Reading the
 *  pack is the one thing here that cannot be instant, which is why this waits on it before
 *  touching the room at all: a game that only half-started is worse than one that did not
 *  start yet. */
export async function handleStart(socket: WebSocket): Promise<void> {
  const presence = present.get(socket);
  if (presence?.role !== 'host') return;

  const room = roomById(presence.roomId);
  if (!room || room.startedAt !== null) return;

  let pack: Pack;
  try {
    pack = await readPack(room.packId);
  } catch {
    // The pack cannot be read right now — nothing to build the board from. The host sees
    // nothing change and can try again.
    return;
  }

  startGame(room);
  beginPlay(room, pack);
  note(room, { kind: 'event', who: '', event: 'started' });
  remember(room);
  broadcast(room);
}

/** The picker chooses a cell, or the host chooses one for them — the same as SIGame's own
 *  board, where either hand may touch it. Anyone else's pick is silently ignored, and so is
 *  one aimed at a cell that is already played or already open. Reads the pack for the
 *  question's own prompt, the same way `handleStart` reads it for the board. */
export async function handlePick(
  socket: WebSocket,
  themeIndex: number,
  questionIndex: number,
): Promise<void> {
  const presence = present.get(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  if (!room || !room.game) return;

  const member = room.members.find((entry) => entry.token === presence.token);
  const isPicker = member !== undefined && member.seat === room.game.pickerSeat;
  if (presence.role !== 'host' && !isPicker) return;

  let pack: Pack;
  try {
    pack = await readPack(room.packId);
  } catch {
    return;
  }

  if (!pickQuestion(room.game, pack, { themeIndex, questionIndex }, [...takenSeats(room)])) return;

  remember(room);
  broadcast(room);
}

/** The picker, or the host acting for them, hands a `secret` question to another seated
 *  player — the same authorization `handlePick` uses for opening a cell. */
export function handleChooseAnswerer(socket: WebSocket, seat: number): void {
  const presence = present.get(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  if (!room?.game) return;

  const member = room.members.find((entry) => entry.token === presence.token);
  const isPicker = member !== undefined && member.seat === room.game.pickerSeat;
  if (presence.role !== 'host' && !isPicker) return;

  if (!room.members.some((entry) => entry.seat === seat)) return;
  if (!chooseAnswerer(room.game, seat, room.rules.answerSeconds)) return;

  remember(room);
  broadcast(room);
}

/** Whoever is at the front of a `stake` auction's turn, or the host acting for them —
 *  never anyone else's seat, whatever they claim to bid. */
function isStakeTurn(room: RoomRecord, presence: Presence): boolean {
  const turnSeat = room.game?.open?.stake?.turn[0];
  if (turnSeat === undefined) return false;
  if (presence.role === 'host') return true;

  const member = room.members.find((entry) => entry.token === presence.token);
  return member?.seat === turnSeat;
}

/** A bid from whoever the auction's turn belongs to. The bid range itself already lives on
 *  `open.stake` (set once, when the question was picked), so this needs no pack read. */
export function handleBid(socket: WebSocket, amount: number): void {
  const presence = present.get(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  const turnSeat = room?.game?.open?.stake?.turn[0];
  if (!room?.game || turnSeat === undefined || !isStakeTurn(room, presence)) return;

  const seatScore = room.scores[turnSeat] ?? 0;
  if (!placeBid(room.game, turnSeat, amount, seatScore, room.rules.answerSeconds)) return;

  remember(room);
  broadcast(room);
}

/** A pass from whoever the auction's turn belongs to. */
export function handlePassBid(socket: WebSocket): void {
  const presence = present.get(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  const turnSeat = room?.game?.open?.stake?.turn[0];
  if (!room?.game || turnSeat === undefined || !isStakeTurn(room, presence)) return;

  if (!passBid(room.game, turnSeat, room.rules.answerSeconds)) return;

  remember(room);
  broadcast(room);
}

/** A player's own private stake for a `stakeAll` question — always their own seat, the
 *  same "never on someone else's behalf" rule `handleBuzz` already follows (D-52). */
export function handleSetStake(socket: WebSocket, amount: number): void {
  const presence = present.get(socket);
  if (presence?.role !== 'player') return;

  const room = roomById(presence.roomId);
  if (!room?.game) return;

  const member = room.members.find((entry) => entry.token === presence.token);
  if (member?.seat === undefined || member.seat === null) return;

  const seatScore = room.scores[member.seat] ?? 0;
  if (!setStake(room.game, member.seat, amount, seatScore)) return;

  remember(room);
  broadcast(room);
}

/** Once the collection window closes, the earliest buzz wins — the same result for
 *  everyone, because it is the server's own record of it, not either phone's. */
function closeRace(room: RoomRecord): void {
  const buzzes = pendingBuzzes.get(room.roomId) ?? new Map<number, number>();
  pendingBuzzes.delete(room.roomId);

  if (!room.game) return;
  resolveRace(room.game, buzzes, room.rules.answerSeconds);
  remember(room);
  broadcast(room);
}

/** The host's explicit "go" (D-30) — buzzers open for the currently picked question, and
 *  stay open: nobody is racing yet, so there is nothing to time out. The ~250ms window only
 *  starts once somebody actually presses (`handleBuzz`) — starting it here instead was the
 *  bug that made the buzzer feel broken: a human's reaction time alone could outlast the
 *  window, so the race silently reset to unarmed before a real player ever got to press. */
export function handleArmBuzzers(socket: WebSocket): void {
  const presence = present.get(socket);
  if (presence?.role !== 'host') return;

  const room = roomById(presence.roomId);
  if (!room || !room.game) return;
  if (!armBuzzers(room.game, room.rules.thinkSeconds)) return;

  pendingBuzzes.set(room.roomId, new Map());
  remember(room);
  broadcast(room);
}

/** A seated player's press. Before the buzzers are armed it is a false start — shutting
 *  that seat out of this question when the room plays with the penalty, otherwise ignored.
 *  Once armed, the first press per seat is recorded, clamped against the plausible range;
 *  the very first press of the race is also what starts its ~250ms collection window, so
 *  every other seat gets the same real chance to be caught in it that the first press had. */
export function handleBuzz(socket: WebSocket, at: number): void {
  const presence = present.get(socket);
  if (presence?.role !== 'player') return;

  const room = roomById(presence.roomId);
  if (!room?.game?.open) return;

  const member = room.members.find((entry) => entry.token === presence.token);
  if (member?.seat === undefined || member.seat === null) return;

  const { open } = room.game;
  if (open.race === null) {
    if (room.rules.falseStart && lockOutFalseStart(room.game, member.seat)) {
      remember(room);
      broadcast(room);
    }
    return;
  }

  if (open.race.winnerSeat !== null || open.lockedOut.includes(member.seat)) return;

  const buzzes = pendingBuzzes.get(room.roomId);
  if (!buzzes || buzzes.has(member.seat)) return;

  buzzes.set(member.seat, clampBuzz(open.race.openedAt, at, Date.now()));
  if (buzzes.size === 1) setTimeout(() => closeRace(room), BUZZ_COLLECTION_WINDOW_MS);
}

/** How a verdict moves the answering seat's score — a noRisk question never costs anything,
 *  whatever the room's own penalty rule says; a stake question always costs the bid on a
 *  wrong answer, whatever it says too (D-52) — the whole point of an auction is that the
 *  bidder risked exactly that amount. Shared by the host's own verdict (`handleJudge`) and
 *  an `options` question's automatic one (`handleSelectAnswer`) — the same rule decides it
 *  either way. */
function verdictDelta(
  rules: GameRules,
  kind: QuestionKind | undefined,
  verdict: { correct: boolean; price: number },
): number {
  const noRisk = kind === 'noRisk';
  const forcedPenalty = kind === 'stake';
  const costsOnWrong = forcedPenalty || (rules.penalty && !noRisk);
  return verdict.correct ? verdict.price : costsOnWrong ? -verdict.price : 0;
}

/** The host's verdict on whoever the race gave the floor to. Reads the pack for the
 *  question's price and right answer, the same way `handlePick` reads it for the prompt. */
export async function handleJudge(socket: WebSocket, correct: boolean): Promise<void> {
  const presence = present.get(socket);
  if (presence?.role !== 'host') return;

  const room = roomById(presence.roomId);
  if (!room || !room.game) return;

  let pack: Pack;
  try {
    pack = await readPack(room.packId);
  } catch {
    return;
  }

  const kind = room.game.open?.kind;
  const result = judgeAnswer(room.game, pack, [...takenSeats(room)], correct);
  if (!result) return;

  const delta = verdictDelta(room.rules, kind, { correct, price: result.price });
  if (delta !== 0) addScore(room, result.winnerSeat, delta);

  remember(room);
  broadcast(room);
}

/** The seat the buzzer race gave the floor to taps straight off the pack's own lettered
 *  `options` instead of answering aloud — always that seat's own pick, the same "never
 *  anyone else's seat" rule `handleBuzz` already follows. Judged the instant it arrives
 *  (`selectAnswer`), the same verdict `handleJudge` would reach by the host's hand. */
export async function handleSelectAnswer(socket: WebSocket, label: string): Promise<void> {
  const presence = present.get(socket);
  if (presence?.role !== 'player') return;

  const room = roomById(presence.roomId);
  if (!room?.game) return;

  const member = room.members.find((entry) => entry.token === presence.token);
  if (member?.seat === undefined || member.seat === null) return;
  if (room.game.open?.race?.winnerSeat !== member.seat) return;

  let pack: Pack;
  try {
    pack = await readPack(room.packId);
  } catch {
    return;
  }

  const kind = room.game.open.kind;
  const result = selectAnswer(room.game, pack, [...takenSeats(room)], member.seat, label);
  if (!result) return;

  const delta = verdictDelta(room.rules, kind, result);
  if (delta !== 0) addScore(room, result.winnerSeat, delta);

  remember(room);
  broadcast(room);
}

/** The host's verdict on one seat of a `forAll` question — every seated player answered at
 *  once, so this is called once per seat rather than once for the whole question. Reads the
 *  pack the same way `handleJudge` does. */
export async function handleJudgeSeat(
  socket: WebSocket,
  seat: number,
  correct: boolean,
): Promise<void> {
  const presence = present.get(socket);
  if (presence?.role !== 'host') return;

  const room = roomById(presence.roomId);
  if (!room?.game) return;

  let pack: Pack;
  try {
    pack = await readPack(room.packId);
  } catch {
    return;
  }

  // A stakeAll question always costs the seat its own staked amount on a wrong answer,
  // whatever the room's penalty rule says (D-52) — the same forced penalty `stake` uses,
  // for the same reason: the point of staking is risking exactly what you chose to.
  const forcedPenalty = room.game.open?.kind === 'stakeAll';
  const result = judgeSeatAnswer(room.game, pack, seat);
  if (!result) return;

  const costsOnWrong = forcedPenalty || room.rules.penalty;
  const delta = correct ? result.price : costsOnWrong ? -result.price : 0;
  if (delta !== 0) addScore(room, seat, delta);

  remember(room);
  broadcast(room);
}

/** The host moves on from a decided question back to the board (D-30). Refused while the
 *  question is still live — judging comes first. Closing the last question of the last
 *  round is what ends the game (`gameEnded`): the room stays exactly as it is, just marked
 *  so the end screen takes over (`phaseOf`) instead of the board. */
export function handleContinue(socket: WebSocket): void {
  const presence = present.get(socket);
  if (presence?.role !== 'host') return;

  const room = roomById(presence.roomId);
  if (!room?.game) return;
  if (!closeQuestion(room.game)) return;
  if (gameEnded(room.game)) room.endedAt = Date.now();

  remember(room);
  broadcast(room);
}

/** The host ends the question outright — the clock ran out, everyone eligible has tried,
 *  or the host simply chooses to move on. Reads the pack for the right answer, the same
 *  way `handleJudge` does. */
export async function handleGiveUp(socket: WebSocket): Promise<void> {
  const presence = present.get(socket);
  if (presence?.role !== 'host') return;

  const room = roomById(presence.roomId);
  if (!room?.game) return;

  let pack: Pack;
  try {
    pack = await readPack(room.packId);
  } catch {
    return;
  }

  if (!giveUpQuestion(room.game, pack)) return;

  remember(room);
  broadcast(room);
}

/** A player marks themselves ready. Nothing waits on it — the host starts when the host
 *  decides. */
export function handleReady(socket: WebSocket, ready: boolean): void {
  const presence = present.get(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  if (!room) return;

  setReady(room, presence.token, ready);
  broadcast(room);
}

/** Anyone in the room may talk, host and watchers included. */
export function handleChat(socket: WebSocket, text: string): void {
  const presence = present.get(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  if (!room) return;

  say(room, presence.token, text);
  broadcast(room);
}

/** The host closes the game for everyone. Whoever holds the role may do it — the key the
 *  creator's browser keeps is a second way in, not the only one (D-41). */
export function handleRemoveRoom(socket: WebSocket): void {
  const presence = present.get(socket);
  if (presence?.role !== 'host') return;

  const room = roomById(presence.roomId);
  if (!room) return;

  removeRoom(room.roomId);
  const farewell = JSON.stringify({ t: 'room_removed', roomId: room.roomId });
  for (const [client, who] of present) {
    if (who.roomId !== room.roomId) continue;
    client.send(farewell);
    present.delete(client);
  }
}

/** Walking out on purpose gives the place up: the seat is free again, and the person is
 *  gone from the room rather than sitting in it greyed out. */
export function handleLeave(socket: WebSocket): void {
  const presence = present.get(socket);
  present.delete(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  if (!room) return;

  forget(room, presence.token);
  broadcast(room);
}

/** A socket that simply went away is somebody whose phone locked or whose train went into
 *  a tunnel. Their seat is held for them (D-28). */
export function handleDisconnect(socket: WebSocket): void {
  const presence = present.get(socket);
  present.delete(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  if (!room) return;

  markAway(room, presence.token);
  broadcast(room);
}

/** The host sends somebody out. Not a ban — they can walk back in. */
export function handleKick(socket: WebSocket, seat: number): void {
  const presence = present.get(socket);
  if (presence?.role !== 'host') return;

  const room = roomById(presence.roomId);
  if (!room) return;

  const member = room.members.find((entry) => entry.seat === seat);
  if (!member) return;

  for (const [client, who] of present) {
    if (who.token !== member.token) continue;
    client.send(JSON.stringify({ t: 'kicked', roomId: room.roomId }));
    present.delete(client);
  }

  forget(room, member.token, 'kicked');
  broadcast(room);
}
