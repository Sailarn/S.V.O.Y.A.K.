import { describe, expect, it } from 'vitest';
import { DEFAULT_SOUND_MAP, SoundMap } from './sounds.ts';

describe('SoundMap', () => {
  it("takes the sample defaults", () => {
    expect(SoundMap.safeParse(DEFAULT_SOUND_MAP).success).toBe(true);
  });

  it('lets a moment play nothing', () => {
    expect(SoundMap.safeParse({ ...DEFAULT_SOUND_MAP, wrong: null }).success).toBe(true);
  });

  it('refuses a sound the library does not have, and a moment left out', () => {
    expect(SoundMap.safeParse({ ...DEFAULT_SOUND_MAP, wrong: 'spongebob' }).success).toBe(false);
    const { wrong: _wrong, ...partial } = DEFAULT_SOUND_MAP;
    expect(SoundMap.safeParse(partial).success).toBe(false);
  });
});
