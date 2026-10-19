import type { RoomListing } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { continueOffer } from '@/state/continue.ts';
import type { RoomMemory } from '@/state/roomMemory.ts';

const memory: RoomMemory = {
  roomId: 'room-1',
  name: 'Гра в четвер',
  pin: '123456',
  role: 'player',
  at: 0,
};

const listing: RoomListing = {
  roomId: 'room-1',
  name: 'Гра в четвер',
  locked: false,
  players: 2,
  seats: 4,
  watchers: 1,
  free: ['player', 'watcher'],
  packName: 'Ребята',
  startedAt: null,
  endedAt: null,
};

describe('continueOffer', () => {
  it('offers the room the server still has', () => {
    expect(continueOffer(memory, listing)).toEqual({
      roomId: 'room-1',
      name: 'Гра в четвер',
      packName: 'Ребята',
      players: 2,
      seats: 4,
      stage: 'lobby',
      returning: true,
    });
  });

  it('describes the room as the server sees it, not as it was remembered', () => {
    const renamed = { ...listing, name: 'Гра в п’ятницю', players: 3 };

    const offer = continueOffer(memory, renamed);

    expect(offer?.name).toBe('Гра в п’ятницю');
    expect(offer?.players).toBe(3);
  });

  it('says a game that has begun has begun', () => {
    expect(continueOffer(memory, { ...listing, startedAt: 1 })?.stage).toBe('playing');
  });

  it('says a game that has ended is over, not still being played', () => {
    expect(continueOffer(memory, { ...listing, startedAt: 1, endedAt: 2 })?.stage).toBe('ended');
  });

  it('asks again from someone who walked out', () => {
    expect(continueOffer({ ...memory, left: true }, listing)?.returning).toBe(false);
  });

  it('offers nothing without a memory, a room, or a match between them', () => {
    expect(continueOffer(null, listing)).toBeNull();
    expect(continueOffer(memory, null)).toBeNull();
    expect(continueOffer(memory, { ...listing, roomId: 'room-2' })).toBeNull();
  });
});
