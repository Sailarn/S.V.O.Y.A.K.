import { create } from 'zustand';

/** This device's own sound settings (D-89): one general volume for the game's sounds and
 *  its music, 0–100, and a switch each for the music in the menus and for the game's
 *  sounds. A question's media keeps its own volume, on its player (D-88). */
export const SETTINGS_KEY = 'svoyak.settings';
export const DEFAULT_VOLUME = 70;

export interface DeviceSound {
  volume: number;
  /** The music in the main menu and the lobby. */
  music: boolean;
  /** The game's own sounds. */
  gameSounds: boolean;
  /** The game's sounds were switched here by hand: from then on this choice, not the room's
   *  "sound on watchers' screens only" rule, decides whether they play on this device. */
  gameSoundsChosen: boolean;
}

const DEFAULT_SOUND: DeviceSound = {
  volume: DEFAULT_VOLUME,
  music: true,
  gameSounds: true,
  gameSoundsChosen: false,
};

export function readSettings(storage: Pick<Storage, 'getItem'>): DeviceSound {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SOUND;
    const parsed = JSON.parse(raw) as Partial<Record<keyof DeviceSound, unknown>> | null;
    const volume = parsed?.volume;
    const flag = (value: unknown, fallback: boolean) =>
      typeof value === 'boolean' ? value : fallback;
    return {
      volume:
        typeof volume === 'number' && Number.isFinite(volume)
          ? Math.min(100, Math.max(0, Math.round(volume)))
          : DEFAULT_VOLUME,
      music: flag(parsed?.music, DEFAULT_SOUND.music),
      gameSounds: flag(parsed?.gameSounds, DEFAULT_SOUND.gameSounds),
      gameSoundsChosen: flag(parsed?.gameSoundsChosen, DEFAULT_SOUND.gameSoundsChosen),
    };
  } catch {
    return DEFAULT_SOUND;
  }
}

function persist(sound: DeviceSound): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(sound));
  } catch {
    // Settings that cannot be saved still apply for this session.
  }
}

interface SettingsState extends DeviceSound {
  setVolume: (volume: number) => void;
  setMusic: (on: boolean) => void;
  setGameSounds: (on: boolean) => void;
}

export const useSettings = create<SettingsState>((set, get) => {
  const save = (change: Partial<DeviceSound>) => {
    const { volume, music, gameSounds, gameSoundsChosen } = { ...get(), ...change };
    persist({ volume, music, gameSounds, gameSoundsChosen });
    set(change);
  };
  return {
    ...(typeof window === 'undefined' ? DEFAULT_SOUND : readSettings(window.localStorage)),
    setVolume: (volume) => save({ volume }),
    setMusic: (music) => save({ music }),
    setGameSounds: (gameSounds) => save({ gameSounds, gameSoundsChosen: true }),
  };
});
