import { describe, expect, it } from 'vitest';
import { forgetGone, notePackServed, noteRoomSent, sentTo, servedFrom } from './perRoom.ts';

describe('what each game costs', () => {
  it('adds up the updates sent to a room and the media served from a pack', () => {
    noteRoomSent('room-a', 1_000);
    noteRoomSent('room-a', 500);
    notePackServed('pack-a', 2_048);

    expect(sentTo('room-a')).toEqual({ messages: 2, bytes: 1_500 });
    expect(servedFrom('pack-a')).toBe(2_048);
  });

  it('forgets rooms and packs the server no longer holds', () => {
    noteRoomSent('room-b', 10);
    notePackServed('pack-b', 10);

    forgetGone(new Set(), new Set());

    expect(sentTo('room-b')).toEqual({ messages: 0, bytes: 0 });
    expect(servedFrom('pack-b')).toBe(0);
  });
});
