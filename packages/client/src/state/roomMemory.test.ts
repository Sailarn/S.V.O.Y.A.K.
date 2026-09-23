import { describe, expect, it } from 'vitest';
import { HOST_KEYS_KEY, LAST_GAME_KEY, readHostKeys, readLastGame } from '@/state/roomMemory.ts';

function storageWith(entries: Record<string, string>): Pick<Storage, 'getItem'> {
  return { getItem: (key) => entries[key] ?? null };
}

const throwingStorage: Pick<Storage, 'getItem'> = {
  getItem: () => {
    throw new Error('denied');
  },
};

describe('readHostKeys', () => {
  it('reads back every room this browser opened', () => {
    const storage = storageWith({ [HOST_KEYS_KEY]: JSON.stringify({ 'room-1': 'key-1' }) });

    expect(readHostKeys(storage)).toEqual({ 'room-1': 'key-1' });
  });

  it('is empty when nothing was ever stored', () => {
    expect(readHostKeys(storageWith({}))).toEqual({});
  });

  it('is empty for something that is not a map of keys', () => {
    expect(readHostKeys(storageWith({ [HOST_KEYS_KEY]: 'null' }))).toEqual({});
    expect(readHostKeys(storageWith({ [HOST_KEYS_KEY]: '{broken' }))).toEqual({});
  });

  it('is empty when the browser denies storage', () => {
    expect(readHostKeys(throwingStorage)).toEqual({});
  });
});

describe('readLastGame', () => {
  it('reads back the last room this browser was in', () => {
    const memory = { roomId: 'room-1', name: 'Гра', pin: '123456', role: 'player', at: 1 };
    const storage = storageWith({ [LAST_GAME_KEY]: JSON.stringify(memory) });

    expect(readLastGame(storage)).toEqual(memory);
  });

  it('is null when nothing was ever stored', () => {
    expect(readLastGame(storageWith({}))).toBeNull();
  });

  it('is null for a memory with no room in it', () => {
    expect(readLastGame(storageWith({ [LAST_GAME_KEY]: '{"roomId":""}' }))).toBeNull();
    expect(readLastGame(storageWith({ [LAST_GAME_KEY]: '{broken' }))).toBeNull();
  });

  it('is null when the browser denies storage', () => {
    expect(readLastGame(throwingStorage)).toBeNull();
  });
});
