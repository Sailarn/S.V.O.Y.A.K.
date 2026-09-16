import type { CreateRoom } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import {
  createRoom,
  firstFreeSeat,
  freeRoles,
  listingOf,
  type Member,
  type RoomRecord,
  startGame,
  viewOf,
} from './room.ts';

const REQUEST: CreateRoom = {
  name: 'Гра у четвер',
  packId: 'a'.repeat(64),
  players: 3,
  rules: { answerSeconds: 25, falseStart: true, penalty: true, automatic: false },
};

function member(overrides: Partial<Member>): Member {
  return {
    token: crypto.randomUUID(),
    role: 'player',
    seat: null,
    name: 'Гравець',
    pic: null,
    connected: true,
    ...overrides,
  };
}

function roomWith(members: Member[], overrides: Partial<RoomRecord> = {}): RoomRecord {
  return { ...createRoom(REQUEST, 'Pack'), members, ...overrides };
}

describe('a new room', () => {
  it('gets a six-digit pin and no password unless one was given', () => {
    const room = createRoom(REQUEST, 'Pack');

    expect(room.pin).toMatch(/^\d{6}$/);
    expect(room.password).toBe('');
    expect(room.startedAt).toBeNull();
  });
});

describe('free roles', () => {
  it('offers the host slot while nobody holds it', () => {
    expect(freeRoles(roomWith([]))).toContain('host');
  });

  it('stops offering the host slot once it is taken', () => {
    const room = roomWith([member({ role: 'host' })]);

    expect(freeRoles(room)).not.toContain('host');
  });

  it('offers the host slot again the moment the host is gone', () => {
    const host = member({ role: 'host' });
    const room = roomWith([host]);
    room.members = [];

    expect(freeRoles(room)).toContain('host');
  });

  it('stops offering a seat when every seat is taken, but still offers watching', () => {
    const room = roomWith([member({ role: 'host' }), ...[1, 2, 3].map((seat) => member({ seat }))]);

    expect(freeRoles(room)).toEqual(['watcher']);
  });
});

describe('seats', () => {
  it('hands out the first free seat, never a chosen one', () => {
    const room = roomWith([member({ seat: 1 }), member({ seat: 3 })]);

    expect(firstFreeSeat(room)).toBe(2);
  });

  it('has none left when the room is full', () => {
    const room = roomWith([1, 2, 3].map((seat) => member({ seat })));

    expect(firstFreeSeat(room)).toBeNull();
  });

  it('keeps a seat for someone who dropped, and shows them as away', () => {
    const room = roomWith([member({ seat: 1, connected: false })]);

    expect(firstFreeSeat(room)).toBe(2);
    expect(viewOf(room).seats[0]?.away).toBe(true);
  });
});

describe('starting the game', () => {
  it('binds each seat to the name sitting in it', () => {
    const room = roomWith([member({ seat: 1, name: 'Оксана' })]);

    startGame(room);

    expect(room.bound).toEqual({ 1: 'Оксана' });
    expect(room.startedAt).not.toBeNull();
  });

  it('shows both names when somebody else is in a bound seat', () => {
    const room = roomWith([member({ seat: 1, name: 'Оксана' })]);
    startGame(room);
    const seated = room.members[0];
    if (seated) seated.name = 'Тарас';

    expect(viewOf(room).seats[0]).toMatchObject({ name: 'Тарас', boundName: 'Оксана' });
  });

  it('does not rebind seats if it is called twice', () => {
    const room = roomWith([member({ seat: 1, name: 'Оксана' })]);
    startGame(room);
    const startedAt = room.startedAt;
    const seated = room.members[0];
    if (seated) seated.name = 'Тарас';

    startGame(room);

    expect(room.bound).toEqual({ 1: 'Оксана' });
    expect(room.startedAt).toBe(startedAt);
  });
});

describe('the game list', () => {
  it('says a room is locked without saying its password', () => {
    const room = roomWith([], { password: 'secret' });

    const listing = listingOf(room);

    expect(listing.locked).toBe(true);
    expect(JSON.stringify(listing)).not.toContain('secret');
  });

  it('counts seats taken, not people present', () => {
    const room = roomWith([member({ seat: 1 }), member({ role: 'watcher' })]);

    expect(listingOf(room)).toMatchObject({ players: 1, seats: 3, watchers: 1 });
  });
});
