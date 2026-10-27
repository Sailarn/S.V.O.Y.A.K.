import type { OpenQuestion } from '@svoyak/protocol';
import type { RoomView, Screen } from './screen.ts';
import { tally } from './tally.ts';

/** The host's part: the moves a person would make in each state, one per state. */

function firstOpenCell(room: RoomView): { themeIndex: number; questionIndex: number } | null {
  const round = room.game?.rounds[room.game.roundIndex];
  for (const [themeIndex, theme] of (round?.themes ?? []).entries()) {
    for (const [questionIndex, question] of theme.questions.entries()) {
      if (!question.played) return { themeIndex, questionIndex };
    }
  }
  return null;
}

/** What the host does about an open question, once per state. */
function hostOnQuestion(host: Screen, open: OpenQuestion, seats: number[]): void {
  if (open.reveal) {
    host.send({ t: 'continue' });
    return;
  }
  if (open.announcing) {
    host.send({ t: 'show_question' });
    return;
  }
  if (open.secretPrice && open.race?.winnerSeat == null) {
    const other = seats.find((seat) => seat !== host.room?.game?.pickerSeat) ?? seats[0];
    host.send({ t: 'choose_answerer', seat: other });
    return;
  }
  if (open.secretPrice?.chosen === null) {
    host.send({ t: 'choose_price', amount: open.secretPrice.maximum });
    return;
  }
  if (open.stake && open.race?.winnerSeat == null) {
    if (open.stake.highBid == null) host.send({ t: 'bid', amount: open.stake.minimum ?? 0 });
    else host.send({ t: 'pass_bid' });
    return;
  }
  if (open.allAnswer) {
    for (const seat of open.allAnswer.pending) {
      if (open.answers[seat] !== undefined && !open.allAnswer.marks?.[seat]) {
        host.send({ t: 'judge_seat', seat, outcome: Math.random() < 0.5 ? 'right' : 'wrong' });
      }
    }
    return;
  }
  for (let press = 0; press < 4; press += 1) host.send({ t: 'next_step' });
  if (open.race === null) {
    host.send({ t: 'arm_buzzers' });
    return;
  }
  if (open.race.winnerSeat != null) {
    host.send({ t: 'judge', outcome: Math.random() < 0.7 ? 'right' : 'wrong' });
  }
}

export function hostReacts(host: Screen, room: RoomView): void {
  const game = room.game;
  if (!game) return;
  const seats = room.seats.map((seat) => seat.seat);
  if (game.show) {
    if (game.show.step === 'chooseFirst') {
      host.send({ t: 'choose_first', seat: game.show.candidates[0] ?? 1 });
    } else host.send({ t: 'advance_show' });
    return;
  }
  if (game.final) {
    host.send({ t: 'choose_striker', seat: game.final.strikers[0] ?? game.final.seats[0] });
    return;
  }
  if (game.open) {
    hostOnQuestion(host, game.open, seats);
    return;
  }
  const cell = firstOpenCell(room);
  if (cell) {
    tally.questionsPicked += 1;
    host.send({ t: 'pick', ...cell });
  }
}
