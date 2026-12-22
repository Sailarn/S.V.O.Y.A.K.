import { describe, expect, it } from 'vitest';
import {
  choiceMade,
  MEDIA_SOUND_KEY,
  mediaSoundFor,
  readMediaPreference,
  readSoundOwners,
  SOUND_OWNERS_KEY,
} from '@/state/mediaSound.ts';

const preference = { volume: 60, muted: false };

describe('mediaSoundFor', () => {
  it("plays at the browser's own preference while the room plays sound everywhere", () => {
    expect(
      mediaSoundFor({
        preference,
        watchersOnlySound: false,
        role: 'player',
        owned: false,
        watcherPresent: true,
      }),
    ).toEqual({ volume: 60, muted: false });
  });

  it("mutes the host and players when sound is on watchers' screens only", () => {
    expect(
      mediaSoundFor({
        preference,
        watchersOnlySound: true,
        role: 'player',
        owned: false,
        watcherPresent: true,
      }).muted,
    ).toBe(true);
    expect(
      mediaSoundFor({
        preference,
        watchersOnlySound: true,
        role: 'host',
        owned: false,
        watcherPresent: true,
      }).muted,
    ).toBe(true);
  });

  it("plays on the host's screen when no watcher is in the room to hear it", () => {
    const device = { preference, watchersOnlySound: true, owned: false, watcherPresent: false };

    expect(mediaSoundFor({ ...device, role: 'host' }).muted).toBe(false);
    expect(mediaSoundFor({ ...device, role: 'player' }).muted).toBe(true);
  });

  it('keeps sound on a watcher screen either way', () => {
    expect(
      mediaSoundFor({
        preference,
        watchersOnlySound: true,
        role: 'watcher',
        owned: false,
        watcherPresent: true,
      }).muted,
    ).toBe(false);
  });

  it("follows the person's own choice once they have touched the player in this game", () => {
    expect(
      mediaSoundFor({
        preference,
        watchersOnlySound: true,
        role: 'player',
        owned: true,
        watcherPresent: true,
      }),
    ).toEqual({ volume: 60, muted: false });
    expect(
      mediaSoundFor({
        preference: { volume: 60, muted: true },
        watchersOnlySound: false,
        role: 'player',
        owned: true,
        watcherPresent: true,
      }).muted,
    ).toBe(true);
  });
});

describe('readMediaPreference', () => {
  it('reads back the level and mute this browser last chose', () => {
    const storage = { getItem: () => JSON.stringify({ volume: 35, muted: true }) };

    expect(readMediaPreference(storage)).toEqual({ volume: 35, muted: true });
  });

  it('starts at full volume, unmuted, with nothing usable stored', () => {
    expect(readMediaPreference({ getItem: () => null })).toEqual({ volume: 100, muted: false });
    expect(
      readMediaPreference({
        getItem: (key) => (key === MEDIA_SOUND_KEY ? '{"volume":"x"}' : null),
      }),
    ).toEqual({ volume: 100, muted: false });
    expect(
      readMediaPreference({
        getItem: () => {
          throw new Error('denied');
        },
      }),
    ).toEqual({ volume: 100, muted: false });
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

describe('choiceMade', () => {
  const unmuted = { volume: 80, muted: false };

  it('keeps the choice made in a game, and makes that game follow it from now on', () => {
    const before = { preference: { volume: 80, muted: true }, owners: {} };

    const after = choiceMade(before, 'room-1', unmuted);

    expect(after).toEqual({ preference: unmuted, owners: { 'room-1': true } });
  });

  it('keeps the choice made outside any game, as on the pack editor’s preview, owning no game', () => {
    const before = { preference: { volume: 80, muted: true }, owners: { 'room-1': true as const } };

    const after = choiceMade(before, null, unmuted);

    expect(after).toEqual({ preference: unmuted, owners: { 'room-1': true } });
  });
});
