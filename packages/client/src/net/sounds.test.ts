import { describe, expect, it } from 'vitest';
import { soundUrl } from '@/net/sounds';

describe('soundUrl', () => {
  it('finds a sound in its own room, by the hash it plays under', () => {
    const hash = 'a'.repeat(64);

    expect(soundUrl('room-1', hash)).toBe(`/api/rooms/room-1/sounds/${hash}`);
  });
});
