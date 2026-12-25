import { describe, expect, it } from 'vitest';
import type { LeftSeat } from './room.ts';
import { member, roomWith } from './roomFixture.ts';
import { seatFor } from './seatChoice.ts';

const leftBy = (name: string, at: number): LeftSeat => ({
  token: `device-${name}`,
  name,
  pic: null,
  at,
});

describe('seatFor', () => {
  it('gives the first free seat in a lobby', () => {
    const room = roomWith([member({ seat: 1 }), member({ seat: 3 })]);

    expect(seatFor(room, 'Тарас')).toEqual({ seat: 2, away: null });
  });

  it('gives a seat nobody holds before an empty one somebody left', () => {
    const room = roomWith([member({ seat: 1, connected: false, awaySince: 1 })]);

    expect(seatFor(room, 'Тарас')).toEqual({ seat: 2, away: null });
  });

  it('gives back the empty seat held under the newcomer’s own name first', () => {
    const away = member({ seat: 2, name: 'Тарас', connected: false, awaySince: 5 });
    const room = roomWith([member({ seat: 1 }), away]);

    expect(seatFor(room, 'Тарас')).toEqual({ seat: 2, away });
  });

  it('gives the seat empty longest when every seat is held', () => {
    const earlier = member({ seat: 3, connected: false, awaySince: 1 });
    const room = roomWith([
      member({ seat: 1 }),
      member({ seat: 2, connected: false, awaySince: 9 }),
      earlier,
    ]);

    expect(seatFor(room, 'Тарас')).toEqual({ seat: 3, away: earlier });
  });

  it('has none when everyone seated is here', () => {
    const room = roomWith([1, 2, 3].map((seat) => member({ seat })));

    expect(seatFor(room, 'Тарас')).toBeNull();
  });

  it('gives a player back the seat they left, not the other one that is free', () => {
    const room = roomWith([]);
    room.left = { 1: leftBy('Ann', 1), 2: leftBy('Bob', 2) };

    expect(seatFor(room, 'Bob')?.seat).toBe(2);
  });

  it('knows the device before the name', () => {
    const room = roomWith([]);
    room.left = { 1: leftBy('Ann', 1), 2: leftBy('Bob', 2) };

    expect(seatFor(room, 'Ann', 'device-Bob')?.seat).toBe(2);
  });

  it('gives a stranger a seat nobody has had before a left one', () => {
    const room = roomWith([]);
    room.left = { 1: leftBy('Ann', 1) };
    room.bound = { 1: 'Ann' };

    expect(seatFor(room, 'Тарас')?.seat).toBe(2);
  });

  it('gives a stranger the seat left longest ago before one still held', () => {
    const room = roomWith([member({ seat: 1, connected: false, awaySince: 1 })]);
    room.left = { 2: leftBy('Ann', 9), 3: leftBy('Bob', 5) };

    expect(seatFor(room, 'Тарас')?.seat).toBe(3);
  });
});
