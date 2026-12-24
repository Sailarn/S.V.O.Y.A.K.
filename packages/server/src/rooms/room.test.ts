import { FEED_KEPT } from '@svoyak/protocol';
import { parsePackage } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { describe, expect, it } from 'vitest';
import { boardFrom } from './game/record.ts';
import { beginPlay, startGame } from './lifecycle.ts';
import { createRoom, firstFreeSeat, freeRoles, listingOf, note, seatFor } from './room.ts';
import { member, REQUEST, roomWith } from './roomFixture.ts';
import { viewOf } from './roomView.ts';

const pack = parsePackage(SAMPLE_PACK_XML);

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

describe('the board, once play begins', () => {
  it('has no game before beginPlay is called', () => {
    const room = roomWith([member({ seat: 1 })]);

    expect(viewOf(room).game).toBeNull();
  });

  it('builds the board from the pack and gives the first seat the first turn', () => {
    const room = roomWith([member({ seat: 2 }), member({ seat: 1 })]);
    startGame(room);

    beginPlay(room, pack);

    expect(viewOf(room).game).toMatchObject({ roundIndex: 0, pickerSeat: 1 });
    expect(viewOf(room).game?.rounds).toEqual(boardFrom(pack));
  });

  it('does not rebuild the board if it is called twice', () => {
    const room = roomWith([member({ seat: 1 })]);
    startGame(room);
    beginPlay(room, pack);
    const firstBoard = room.game;

    beginPlay(room, pack);

    expect(room.game).toBe(firstBoard);
  });

  it('is still there once the game has ended, for the end screen to read', () => {
    const room = roomWith([member({ seat: 1 })], { endedAt: Date.now() });
    startGame(room);
    beginPlay(room, pack);

    expect(viewOf(room).phase).toBe('ended');
    expect(viewOf(room).game).not.toBeNull();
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

describe('the feed', () => {
  it('keeps what people said and what the room did, oldest first', () => {
    const room = roomWith([]);

    note(room, { kind: 'event', who: 'Оксана', event: 'joined' });
    note(room, { kind: 'chat', who: 'Оксана', text: 'привіт', role: 'player' });

    expect(room.feed.map((entry) => entry.kind)).toEqual(['event', 'chat']);
    expect(room.feed.at(-1)).toMatchObject({ who: 'Оксана', text: 'привіт', role: 'player' });
  });

  it('collapses one person going and coming repeatedly into a single line', () => {
    const room = roomWith([]);

    note(room, { kind: 'event', who: 'Ігор', event: 'back' });
    note(room, { kind: 'event', who: 'Ігор', event: 'back' });
    note(room, { kind: 'event', who: 'Ігор', event: 'back' });

    expect(room.feed).toHaveLength(1);
  });

  it('keeps two arrivals apart even when the two people share a name', () => {
    const room = roomWith([]);

    note(room, { kind: 'event', who: 'Ігор', event: 'joined' });
    note(room, { kind: 'event', who: 'Ігор', event: 'joined' });

    expect(room.feed).toHaveLength(2);
  });

  it('never grows past the last hundred messages', () => {
    const room = roomWith([]);

    for (let line = 0; line < FEED_KEPT + 20; line += 1) {
      note(room, { kind: 'chat', who: 'Оксана', text: `line ${line}`, role: 'player' });
    }

    expect(room.feed).toHaveLength(FEED_KEPT);
    expect(room.feed[0]).toMatchObject({ text: 'line 20' });
  });

  it('keeps what people said however much happens after it', () => {
    const room = roomWith([]);
    note(room, { kind: 'chat', who: 'Оксана', text: 'привіт', role: 'player' });

    for (let line = 0; line < FEED_KEPT + 20; line += 1) {
      note(room, { kind: 'event', who: `Гість ${line}`, event: 'joined' });
    }

    expect(room.feed).toHaveLength(FEED_KEPT + 1);
    expect(room.feed[0]).toMatchObject({ text: 'привіт' });
  });
});

describe('seatFor', () => {
  it('gives a seat nobody holds before an empty one somebody left', () => {
    const room = roomWith([member({ seat: 1, connected: false, awaySince: 1 })]);

    expect(seatFor(room, 'Тарас')).toEqual({ seat: 2, away: null });
  });

  it('gives back the empty seat held under the newcomer’s own name first', () => {
    const left = member({ seat: 2, name: 'Тарас', connected: false, awaySince: 5 });
    const room = roomWith([member({ seat: 1 }), left]);

    expect(seatFor(room, 'Тарас')).toEqual({ seat: 2, away: left });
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
});
