import { describe, expect, it } from 'vitest';
import { effectiveVolume, readSoundOwners, SOUND_OWNERS_KEY } from '@/state/sound.ts';

describe('effectiveVolume', () => {
  it('plays at the device volume while the room plays sound everywhere', () => {
    expect(
      effectiveVolume({ volume: 70, watchersOnlySound: false, role: 'player', owned: false }),
    ).toBe(70);
  });

  it("mutes the host and players when sound is on watchers' screens only", () => {
    expect(
      effectiveVolume({ volume: 70, watchersOnlySound: true, role: 'player', owned: false }),
    ).toBe(0);
    expect(
      effectiveVolume({ volume: 70, watchersOnlySound: true, role: 'host', owned: false }),
    ).toBe(0);
  });

  it('keeps sound on a watcher screen either way', () => {
    expect(
      effectiveVolume({ volume: 70, watchersOnlySound: true, role: 'watcher', owned: false }),
    ).toBe(70);
  });

  it("follows the device's own volume once its owner has taken control", () => {
    expect(
      effectiveVolume({ volume: 40, watchersOnlySound: true, role: 'player', owned: true }),
    ).toBe(40);
  });
});

describe('readSoundOwners', () => {
  it('reads back every game this browser took its own sound control in', () => {
    const storage = { getItem: () => JSON.stringify({ 'room-1': true }) };

    expect(readSoundOwners(storage)).toEqual({ 'room-1': true });
  });

  it('is empty when nothing is stored, it is unreadable, or storage is denied', () => {
    expect(readSoundOwners({ getItem: () => null })).toEqual({});
    expect(
      readSoundOwners({ getItem: (key) => (key === SOUND_OWNERS_KEY ? '[1]' : null) }),
    ).toEqual({});
    expect(
      readSoundOwners({
        getItem: () => {
          throw new Error('denied');
        },
      }),
    ).toEqual({});
  });
});
