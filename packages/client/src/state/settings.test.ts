import { describe, expect, it } from 'vitest';
import { DEFAULT_VOLUME, readSettings, SETTINGS_KEY } from '@/state/settings.ts';

const stored = (value: unknown) => ({
  getItem: (key: string) => (key === SETTINGS_KEY ? JSON.stringify(value) : null),
});

describe('readSettings', () => {
  it('starts with the music and the game sounds on, at the default volume', () => {
    expect(readSettings({ getItem: () => null })).toEqual({
      volume: DEFAULT_VOLUME,
      music: true,
      gameSounds: true,
      gameSoundsChosen: false,
    });
  });

  it('keeps what was chosen, the volume within 0–100', () => {
    expect(
      readSettings(
        stored({ volume: 140, music: false, gameSounds: false, gameSoundsChosen: true }),
      ),
    ).toEqual({ volume: 100, music: false, gameSounds: false, gameSoundsChosen: true });
  });

  it('reads an older save with only the volume', () => {
    expect(readSettings(stored({ volume: 30 }))).toMatchObject({ volume: 30, music: true });
  });

  it('falls back to the defaults on anything unreadable', () => {
    expect(readSettings({ getItem: () => '{broken' }).volume).toBe(DEFAULT_VOLUME);
  });
});
