import type { WebSocket } from 'ws';
import {
  chooseAnswerer,
  chooseSecretPrice,
  passBid,
  passWhoCannotOutbid,
  placeBid,
  setStake,
} from '../game/handover.ts';
import { clockNow } from '../game/pause.ts';
import { skipWaiting } from '../game/skipWaiting.ts';
import type { RoomRecord } from '../room.ts';
import { commit, isPickerOrHost, type Presence, seatOf, senderOf } from './session.ts';
import { acceptIfNoQuestion } from './verdict.ts';

/** The picker, or the host acting for them, hands a `secret` question to another seated
 *  player — the same authorization `handlePick` uses for opening a cell. */
export function handleChooseAnswerer(socket: WebSocket, seat: number): void {
  const sender = senderOf(socket);
  const game = sender?.room.game;
  if (!sender || !game || !isPickerOrHost(sender.room, sender.presence)) return;

  const { room } = sender;
  if (!room.members.some((entry) => entry.seat === seat)) return;
  if (!chooseAnswerer(game, seat, clockNow(game))) return;
  commit(room);
  void acceptIfNoQuestion(room);
}

/** Whoever a `secret` question was handed to names its price, or the host does for them
 *  (D-58) — never anyone else, the picker included. */
export function handleChoosePrice(socket: WebSocket, amount: number): void {
  const sender = senderOf(socket);
  const game = sender?.room.game;
  if (!sender || !game) return;

  const { room, presence } = sender;
  const answerer = game.open?.race?.winnerSeat;
  if (presence.role !== 'host' && (answerer == null || seatOf(room, presence) !== answerer)) return;

  if (!chooseSecretPrice(game, amount)) return;
  commit(room);
  void acceptIfNoQuestion(room);
}

/** The seat at the front of a `stake` auction's turn, when the sender may act for it: that
 *  seat's own player, or the host acting for them — never anyone else's seat, whatever they
 *  claim to bid. Null otherwise. */
function stakeTurnFor(room: RoomRecord, presence: Presence): number | null {
  const turnSeat = room.game?.open?.stake?.turn[0];
  if (turnSeat === undefined) return null;
  if (presence.role === 'host') return turnSeat;
  return seatOf(room, presence) === turnSeat ? turnSeat : null;
}

/** A bid from whoever the auction's turn belongs to. The bid range itself already lives on
 *  `open.stake` (set once, when the question was picked), so this needs no pack read. */
export function handleBid(socket: WebSocket, amount: number): void {
  const sender = senderOf(socket);
  const game = sender?.room.game;
  if (!sender || !game) return;

  const { room } = sender;
  const turnSeat = stakeTurnFor(room, sender.presence);
  if (turnSeat === null) return;

  const seatScore = room.scores[turnSeat] ?? 0;
  if (!placeBid(game, { seat: turnSeat, amount, seatScore, now: clockNow(game) })) return;
  passWhoCannotOutbid(game, room.scores, clockNow(game));
  commit(room);
}

/** A pass from whoever the auction's turn belongs to. */
export function handlePassBid(socket: WebSocket): void {
  const sender = senderOf(socket);
  const game = sender?.room.game;
  if (!sender || !game) return;

  const { room } = sender;
  const turnSeat = stakeTurnFor(room, sender.presence);
  if (turnSeat === null) return;

  if (!passBid(game, turnSeat, clockNow(game))) return;
  commit(room);
}

/** A player's own private stake for a `stakeAll` question — always their own seat, the
 *  same "never on someone else's behalf" rule `handleBuzz` already follows (D-52). */
export function handleSetStake(socket: WebSocket, amount: number): void {
  const sender = senderOf(socket, 'player');
  const game = sender?.room.game;
  if (!sender || !game) return;

  const { room } = sender;
  const seat = seatOf(room, sender.presence);
  if (seat === null) return;

  const seatScore = room.scores[seat] ?? 0;
  if (!setStake(game, { seat, amount, seatScore })) return;
  commit(room);
}

/** The host stops waiting for a stake or a bid (D-236): one player's, or everybody's. */
export function handleSkipWaiting(socket: WebSocket, seat: number | undefined): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game) return;

  const { room } = sender;
  if (!skipWaiting(game, { seat, scores: room.scores }, clockNow(game))) return;
  commit(room);
}
