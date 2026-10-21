import { between } from './report.ts';
import type { RoomView, Screen } from './screen.ts';
import { BUZZ_DELAY_MS } from './settings.ts';
import { buzzSettled } from './tally.ts';

/** A player's part: strike a final theme in turn, stake, write, and race to buzz. */

/** A finalist whose turn it is strikes the first theme still standing (D-73). */
export function playerStrikes(player: Screen, room: RoomView): void {
  const game = room.game;
  const final = game?.final;
  if (!game || !final || game.open || player.seat === null) return;
  if (!final.strikers.includes(player.seat)) return;
  // A struck theme's question counts as played.
  const themes = game.rounds[game.roundIndex]?.themes ?? [];
  const standing = themes.findIndex((theme) =>
    theme.questions.some((question) => !question.played),
  );
  if (standing >= 0) player.send({ t: 'strike_theme', themeIndex: standing });
}

export function playerReacts(
  player: Screen,
  room: RoomView,
  table: { buzzed: Set<string>; settling: Array<(room: RoomView) => boolean> },
): void {
  playerStrikes(player, room);
  const open = room.game?.open;
  const seat = player.seat;
  if (!open || seat === null || open.reveal) return;
  const key = `${room.game?.roundIndex}-${open.themeIndex}-${open.questionIndex}`;

  if (open.stakeAll?.pending.includes(seat)) player.send({ t: 'set_stake', amount: 100 });
  if (open.allAnswer?.pending.includes(seat) && open.answers[seat] === undefined) {
    player.send({ t: 'submit_answer', text: 'Відповідь' });
  }
  const race = open.race;
  const raceKey = `${key}-${race?.openedAt}`;
  if (
    race &&
    race.winnerSeat == null &&
    !table.buzzed.has(raceKey) &&
    !open.lockedOut.includes(seat)
  ) {
    table.buzzed.add(raceKey);
    const armedSeen = Date.now();
    setTimeout(() => {
      player.send({ t: 'buzz', at: race.openedAt + (Date.now() - armedSeen) });
      const sentAt = Date.now();
      const waiting = (next: RoomView) => {
        const winner = next.game?.open?.race?.winnerSeat;
        if (winner != null && buzzSettled.length < 10_000) buzzSettled.push(Date.now() - sentAt);
        return winner != null;
      };
      table.settling.push(waiting);
    }, between(BUZZ_DELAY_MS));
  }
}
