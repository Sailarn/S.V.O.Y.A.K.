import { describe, expect, it } from 'vitest';
import { member, roomWith } from './roomFixture.ts';
import { viewOf } from './roomView.ts';

/** A finished game whose player in seat 2 left and was forgotten. */
function endedWithOneGone() {
  const room = roomWith([member({ seat: 1, name: 'Оксана' })]);
  room.startedAt = 1;
  room.endedAt = 2;
  room.bound = { 1: 'Оксана', 2: 'Тарас' };
  room.scores = { 1: 500, 2: 900 };
  return room;
}

describe('viewOf', () => {
  it('keeps a seat whose player left in the standings of a finished game', () => {
    const room = endedWithOneGone();

    const seats = viewOf(room).seats;

    expect(seats.map(({ seat, name, score, away }) => ({ seat, name, score, away }))).toEqual([
      { seat: 1, name: 'Оксана', score: 500, away: false },
      { seat: 2, name: 'Тарас', score: 900, away: true },
    ]);
  });

  it('leaves out a seat nobody is in while the game is still going', () => {
    const room = endedWithOneGone();
    room.endedAt = null;

    expect(viewOf(room).seats.map((seat) => seat.seat)).toEqual([1]);
  });

  it('gives every seat its player’s own colour, kept on the seat of one who left', () => {
    const room = roomWith([
      member({ seat: 1, name: 'Оксана' }),
      member({ seat: 2, name: 'Петро' }),
    ]);
    room.startedAt = 1;
    room.left = { 3: { token: 'gone', name: 'Тарас', pic: null, color: 7, at: 1 } };

    const { seats, leftSeats } = viewOf(room);
    const colors = [...seats, ...leftSeats].map(({ seat, color }) => [seat, color]);

    expect(colors).toEqual([
      [1, 0],
      [2, 1],
      [3, 7],
    ]);
  });
});
