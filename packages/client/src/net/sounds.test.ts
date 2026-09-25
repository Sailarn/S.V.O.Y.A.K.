import { describe, expect, it } from 'vitest';
import { soundUrl } from '@/net/sounds';

describe('soundUrl', () => {
  it('finds the game’s own sounds among its files', () => {
    expect(soundUrl('applause_big')).toBe('/sounds/applause_big.mp3');
  });

  it('finds a host’s own sound on the server', () => {
    const hash = 'a'.repeat(64);

    expect(soundUrl(`mine:${hash}`)).toBe(`/api/sounds/${hash}`);
  });
});
