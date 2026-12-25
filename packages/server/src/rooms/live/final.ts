import type { WebSocket } from 'ws';
import {
  chooseStriker,
  type Finalist,
  nextFinalTheme,
  startFinal,
  strikersNow,
  strikeTheme,
} from '../game/final.ts';
import { placeEmptyStakes } from '../game/forcedMoves.ts';
import { note, type RoomRecord, seatName } from '../room.ts';
import { commit, packOf, seatOf, senderOf } from './session.ts';

/** Who plays SIGame's final (D-73): every seated player with a score above zero — or every
 *  seated player, when the room says so — in seat order, with the score that places them in
 *  the striking order. */
export function finalistsOf(room: RoomRecord): Finalist[] {
  return room.members
    .flatMap((member) => (member.seat === null ? [] : [member.seat]))
    .sort((left, right) => left - right)
    .map((seat) => ({ seat, score: room.scores[seat] ?? 0 }))
    .filter((finalist) => room.rules.finalForEveryone || finalist.score > 0);
}

/** Starts the final when the round on the board is one the pack marks `final` and it has
 *  not started yet — reached by playing on, by the host moving the board there, or as the
 *  game's very first round. Says how it went: `nobody` when no finalist qualified, which
 *  the caller decides about — the end of the game when play reached it, nothing when the
 *  host only moved the board there. */
export async function startFinalIfDue(
  room: RoomRecord,
): Promise<'striking' | 'question' | 'nobody' | 'none'> {
  const game = room.game;
  if (game?.rounds[game.roundIndex]?.kind !== 'final') return 'none';
  if (game.final?.roundIndex === game.roundIndex) return 'none';

  const pack = await packOf(room);
  if (!pack) return 'none';
  const started = startFinal(game, pack, finalistsOf(room));
  placeEmptyStakes(game, room.scores);
  if (started === 'striking' || started === 'question') commit(room);
  return started;
}

/** When the room plays every final theme (D-145): the theme just played is done, and the
 *  striking starts over among the themes left — or, with one left, it opens. False when the
 *  final is over (nothing left, or nobody left to play it), for the caller to end it. */
export async function playNextFinalTheme(room: RoomRecord): Promise<boolean> {
  const pack = await packOf(room);
  if (!pack || !room.game) return false;
  const next = nextFinalTheme(room.game, pack, finalistsOf(room));
  placeEmptyStakes(room.game, room.scores);
  return next !== 'over';
}

/** A finalist strikes a theme on their own turn, or the host does for whoever has it; the
 *  feed names whose strike it was. */
export async function handleStrikeTheme(socket: WebSocket, themeIndex: number): Promise<void> {
  const sender = senderOf(socket);
  const game = sender?.room.game;
  if (!sender || !game) return;

  const { room, presence } = sender;
  const [turn] = strikersNow(game);
  const theme = game.rounds[game.roundIndex]?.themes[themeIndex]?.name ?? '';
  const pack = await packOf(room);
  if (!pack || turn === undefined) return;

  const striker = presence.role === 'host' ? 'host' : seatOf(room, presence);
  if (striker === null || !strikeTheme(game, pack, { striker, themeIndex })) return;
  placeEmptyStakes(game, room.scores);
  const subject = seatName(room, turn) ?? '';
  note(room, {
    kind: 'event',
    who: subject,
    event: 'themeStruck',
    detail: { kind: 'strike', subject, theme },
  });
  commit(room);
}

/** The host settles a final turn shared by players tied on score. */
export function handleChooseStriker(socket: WebSocket, seat: number): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game || !chooseStriker(game, seat)) return;
  commit(sender.room);
}
