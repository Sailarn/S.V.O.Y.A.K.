import { describe, expect, it } from 'vitest';
import { soundUrl } from '@/net/sounds';

describe('soundUrl', () => {
  it('finds a room’s sound on the server, by the hash it plays under', () => {
    const hash = 'a'.repeat(64);

    expect(soundUrl(hash)).toBe(`/api/sounds/${hash}`);
  });
});
