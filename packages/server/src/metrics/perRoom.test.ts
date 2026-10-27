import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { roomWith } from '../rooms/roomFixture.ts';
import { remember, resetRooms } from '../rooms/store.ts';
import { notePackServed, noteRoomSent, pendingSpend, takeSpend } from './perRoom.ts';

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-spend-'));
  resetRooms();
  takeSpend();
});

describe('what each game spends', () => {
  it('adds up the updates sent to a room', () => {
    noteRoomSent('room-a', 1_000);
    noteRoomSent('room-a', 500);

    expect(pendingSpend('room-a')).toEqual({ updates: 2, updateBytes: 1_500, mediaBytes: 0 });
  });

  it('shares a pack’s media among the games playing it', () => {
    const first = roomWith([]);
    const second = roomWith([]);
    remember(first);
    remember(second);

    notePackServed(first.packId, 1_000);

    expect(pendingSpend(first.roomId).mediaBytes).toBe(500);
    expect(pendingSpend(second.roomId).mediaBytes).toBe(500);
  });

  it('hands over what it counted once, then starts again', () => {
    noteRoomSent('room-a', 10);

    const taken = takeSpend();

    expect(taken.get('room-a')?.updates).toBe(1);
    expect(pendingSpend('room-a').updates).toBe(0);
  });
});
