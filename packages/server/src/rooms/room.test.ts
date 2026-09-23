import { type CreateRoom, FEED_KEPT } from '@svoyak/protocol';
import { parsePackage } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { describe, expect, it } from 'vitest';
import { boardFrom } from './game/record.ts';
import {
  addScore,
  beginPlay,
  correctScore,
  createRoom,
  firstFreeSeat,
  freeRoles,
  listingOf,
  type Member,
  moveSeat,
  note,
  type RoomRecord,
  startGame,
  viewOf,
} from './room.ts';

const REQUEST: CreateRoom = {
  name: 'Гра у четвер',
  packId: 'a'.repeat(64),
  players: 3,
  rules: {
    thinkSeconds: 25,
    answerSeconds: 25,
    falseStart: true,
    penalty: true,
    automatic: false,
    watchersOnlySound: false,
  },
};

const pack = parsePackage(SAMPLE_PACK_XML);

function member(overrides: Partial<Member>): Member {
  return {
    token: crypto.randomUUID(),
    role: 'player',
    seat: null,
    name: 'Гравець',
    pic: null,
    connected: true,
    ready: false,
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

describe('addScore', () => {
  it('starts a seat from zero', () => {
    const room = roomWith([member({ seat: 1 })]);

    addScore(room, 1, 300);

    expect(room.scores[1]).toBe(300);
  });

  it('adds to whatever the seat already has, including going negative', () => {
    const room = roomWith([member({ seat: 1 })]);
    room.scores[1] = 100;

    addScore(room, 1, -300);

    expect(room.scores[1]).toBe(-200);
  });
});

describe('correctScore', () => {
  it("sets a seat's score and says so in the feed, from and to", () => {
    const room = roomWith([member({ seat: 1, name: 'Оксана' })]);
    room.scores[1] = 800;

    expect(correctScore(room, { seat: 1, score: 1200 }, 'Богдан')).toBe(true);

    expect(room.scores[1]).toBe(1200);
    expect(room.feed.at(-1)).toMatchObject({
      kind: 'event',
      event: 'scoreChanged',
      who: 'Богдан',
      detail: { kind: 'score', subject: 'Оксана', from: 800, to: 1200 },
    });
  });

  it('names a seat by the nickname bound to it when nobody sits there right now', () => {
    const room = roomWith([]);
    room.bound[2] = 'Ігор';
    room.scores[2] = 0;

    correctScore(room, { seat: 2, score: -100 }, 'Богдан');

    expect(room.feed.at(-1)?.detail).toEqual({ kind: 'score', subject: 'Ігор', from: 0, to: -100 });
  });

  it('refuses a seat nobody ever played, and a score that does not change', () => {
    const room = roomWith([member({ seat: 1 })]);
    room.scores[1] = 500;

    expect(correctScore(room, { seat: 7, score: 100 }, 'Богдан')).toBe(false);
    expect(correctScore(room, { seat: 1, score: 500 }, 'Богдан')).toBe(false);
    expect(room.feed).toEqual([]);
  });
});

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
    note(room, { kind: 'chat', who: 'Оксана', text: 'привіт' });

    expect(room.feed.map((entry) => entry.kind)).toEqual(['event', 'chat']);
    expect(room.feed.at(-1)).toMatchObject({ who: 'Оксана', text: 'привіт' });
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

  it('never grows past the last hundred lines', () => {
    const room = roomWith([]);

    for (let line = 0; line < FEED_KEPT + 20; line += 1) {
      note(room, { kind: 'chat', who: 'Оксана', text: `line ${line}` });
    }

    expect(room.feed).toHaveLength(FEED_KEPT);
    expect(room.feed[0]).toMatchObject({ text: 'line 20' });
  });
});
