import { MAX_SEATS } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { pack } from './game/fixture.ts';
import { pickQuestion } from './game/pick.ts';
import { startGameRecord } from './game/record.ts';
import { member, roomWith } from './roomFixture.ts';
import { addSeat, moveSeat, removeSeat } from './seats.ts';

describe('moveSeat', () => {
  it('swaps two people, leaving every score with its seat', () => {
    const oksana = member({ seat: 1, name: 'Оксана', token: 'a' });
    const ihor = member({ seat: 2, name: 'Ігор', token: 'b' });
    const room = roomWith([oksana, ihor]);
    room.scores = { 1: 800, 2: 300 };
    room.bound = { 1: 'Ігор', 2: 'Оксана' };

    expect(moveSeat(room, { from: 1, to: 2 }, 'Богдан')).toEqual(['a', 'b']);

    expect(oksana.seat).toBe(2);
    expect(ihor.seat).toBe(1);
    expect(room.scores).toEqual({ 1: 800, 2: 300 });
    expect(room.bound).toEqual({ 1: 'Ігор', 2: 'Оксана' });
    expect(room.feed.at(-1)).toMatchObject({
      event: 'seatsChanged',
      who: 'Богдан',
      detail: { kind: 'seats', subject: 'Оксана', other: 'Ігор', from: 1, to: 2 },
    });
  });

  it('moves somebody into an empty seat', () => {
    const oksana = member({ seat: 1, name: 'Оксана', token: 'a' });
    const room = roomWith([oksana]);

    expect(moveSeat(room, { from: 1, to: 3 }, 'Богдан')).toEqual(['a']);

    expect(oksana.seat).toBe(3);
    expect(room.feed.at(-1)?.detail).toEqual({
      kind: 'seats',
      subject: 'Оксана',
      other: null,
      from: 1,
      to: 3,
    });
  });

  it('refuses an empty seat to move from, a seat the room does not have, or the same seat', () => {
    const room = roomWith([member({ seat: 1, token: 'a' })]);

    expect(moveSeat(room, { from: 2, to: 1 }, 'Богдан')).toBeNull();
    expect(moveSeat(room, { from: 1, to: 9 }, 'Богдан')).toBeNull();
    expect(moveSeat(room, { from: 1, to: 1 }, 'Богдан')).toBeNull();
    expect(room.feed).toEqual([]);
  });
});

describe('addSeat', () => {
  it('adds an empty seat at the end, and the feed says so', () => {
    const room = roomWith([]);

    const added = addSeat(room, 'Богдан');

    expect(added).toBe(true);
    expect(room.seats).toBe(4);
    expect(room.feed.at(-1)).toMatchObject({
      event: 'seatAdded',
      who: 'Богдан',
      detail: { kind: 'seat', seat: 4, subject: null },
    });
  });

  it('stops at the most seats a room can have', () => {
    const room = roomWith([], { seats: MAX_SEATS });

    expect(addSeat(room, 'Богдан')).toBe(false);
    expect(room.seats).toBe(MAX_SEATS);
  });
});

describe('removeSeat', () => {
  it('takes the seat with its score, name and statistics; the seats after it move down', () => {
    const oksana = member({ seat: 1, name: 'Оксана', token: 'a' });
    const ihor = member({ seat: 3, name: 'Ігор', token: 'c' });
    const room = roomWith([oksana, ihor], { seats: 4 });
    room.scores = { 1: 100, 2: 200, 3: 300, 4: 400 };
    room.bound = { 1: 'Оксана', 2: 'Петро', 3: 'Ігор' };
    room.stats = {
      0: {
        tallies: {
          2: { right: 1, wrong: 0, won: 200, lost: 0 },
          3: { right: 0, wrong: 1, won: 0, lost: 300 },
        },
        scoresAfter: { 1: 100, 2: 200, 3: 300 },
      },
    };

    const result = removeSeat(room, 2, 'Богдан');

    expect(result).toEqual({ sentOut: null, moved: ['c'] });
    expect(room.seats).toBe(3);
    expect(ihor.seat).toBe(2);
    expect(oksana.seat).toBe(1);
    expect(room.scores).toEqual({ 1: 100, 2: 300, 3: 400 });
    expect(room.bound).toEqual({ 1: 'Оксана', 2: 'Ігор' });
    expect(room.stats[0]).toEqual({
      tallies: { 2: { right: 0, wrong: 1, won: 0, lost: 300 } },
      scoresAfter: { 1: 100, 2: 300 },
    });
    expect(room.feed.at(-1)).toMatchObject({
      event: 'seatRemoved',
      detail: { kind: 'seat', seat: 2, subject: null },
    });
  });

  it('sends out whoever sat in it', () => {
    const petro = member({ seat: 2, name: 'Петро', token: 'b' });
    const room = roomWith([petro]);

    const result = removeSeat(room, 2, 'Богдан');

    expect(result?.sentOut).toBe('b');
    expect(room.members).toEqual([]);
    expect(room.feed.at(-1)?.detail).toEqual({ kind: 'seat', seat: 2, subject: 'Петро' });
  });

  it('passes the turn to pick on when it was the removed seat’s, and follows it down otherwise', () => {
    const oksana = member({ seat: 1, token: 'a' });
    const ihor = member({ seat: 3, token: 'c' });
    const picking = roomWith([oksana, ihor], { game: startGameRecord(pack, [1, 3]) });
    const later = roomWith([oksana, ihor], { game: startGameRecord(pack, [1, 3]) });
    if (picking.game) picking.game.pickerSeat = 2;
    if (later.game) later.game.pickerSeat = 3;

    removeSeat(picking, 2, 'Богдан');
    removeSeat(later, 2, 'Богдан');

    expect(picking.game?.pickerSeat).toBe(1);
    expect(later.game?.pickerSeat).toBe(2);
  });

  it('refuses with a question open, once the final has begun, below two seats, or a seat it lacks', () => {
    const open = roomWith([], { game: startGameRecord(pack, [1]) });
    pickQuestion(
      open.game ?? startGameRecord(pack, [1]),
      pack,
      { themeIndex: 0, questionIndex: 0 },
      [1],
    );
    const final = roomWith([], { game: startGameRecord(pack, [1]) });
    if (final.game)
      final.game.final = { roundIndex: 1, seats: [1], order: [[1]], slot: 0, struck: [] };
    const two = roomWith([], { seats: 2 });

    expect(removeSeat(open, 2, 'Богдан')).toBeNull();
    expect(removeSeat(final, 2, 'Богдан')).toBeNull();
    expect(removeSeat(two, 2, 'Богдан')).toBeNull();
    expect(removeSeat(roomWith([]), 7, 'Богдан')).toBeNull();
  });
});
