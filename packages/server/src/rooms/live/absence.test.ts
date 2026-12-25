import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { admit, markAway } from '../members.ts';
import type { RoomRecord } from '../room.ts';
import { member, roomWith } from '../roomFixture.ts';
import { ABSENCE_NOTED_MS, noteAbsence } from './absence.ts';

const LEFT_AT = 1_700_000_000_000;

/** A room somebody has just dropped out of, and the way back in for them. */
function dropped(): { room: RoomRecord; comeBack: () => void } {
  const player = member({ seat: 1, name: 'Оксана' });
  const room = roomWith([player]);
  markAway(room, player.token);
  noteAbsence(room, player.token);
  return {
    room,
    comeBack: () => admit(room, 'player', { name: 'Оксана', pic: null, token: player.token }),
  };
}

describe('an absence in the feed', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: LEFT_AT });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is not written for a connection that comes straight back', () => {
    const { room, comeBack } = dropped();

    vi.advanceTimersByTime(ABSENCE_NOTED_MS - 1);
    comeBack();
    vi.advanceTimersByTime(ABSENCE_NOTED_MS);

    expect(room.feed).toEqual([]);
  });

  it('is one line, saying how long it was once they are back', () => {
    const { room, comeBack } = dropped();

    vi.advanceTimersByTime(ABSENCE_NOTED_MS);
    const gone = room.feed.map(({ event }) => event);
    vi.advanceTimersByTime(161_000 - ABSENCE_NOTED_MS);
    comeBack();

    expect(gone).toEqual(['away']);
    expect(room.feed).toHaveLength(1);
    expect(room.feed[0]).toMatchObject({
      event: 'back',
      detail: { kind: 'absence', seconds: 161 },
    });
  });
});
