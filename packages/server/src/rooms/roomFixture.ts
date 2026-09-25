import { type CreateRoom, DEFAULT_SOUND_MAP } from '@svoyak/protocol';
import { createRoom, type Member, type RoomRecord } from './room.ts';

/** Rooms for the room-level tests: a request to open one, a member, a room holding them. */
export const REQUEST: CreateRoom = {
  name: 'Гра у четвер',
  packId: 'a'.repeat(64),
  players: 3,
  rules: {
    thinkSeconds: 25,
    answerSeconds: 25,
    falseStart: true,
    falseStartSeconds: 3,
    penalty: true,
    automatic: false,
    watchersOnlySound: false,
    finalForEveryone: false,
    autoPause: true,
    soundMap: DEFAULT_SOUND_MAP,
  },
};

export function member(overrides: Partial<Member>): Member {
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

export function roomWith(members: Member[], overrides: Partial<RoomRecord> = {}): RoomRecord {
  return { ...createRoom(REQUEST, 'Pack'), members, ...overrides };
}
