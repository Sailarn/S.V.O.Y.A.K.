import { describe, expect, it } from 'vitest';
import { member, roomWith } from './roomFixture.ts';
import { moveSeat } from './seats.ts';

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
