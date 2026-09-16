import { create } from 'zustand';

/** One general volume, 0–100. Zero is mute; there is no second control that could
 *  disagree with it. */
export const SETTINGS_KEY = 'svoyak.settings';
export const DEFAULT_VOLUME = 70;

export function readVolume(storage: Pick<Storage, 'getItem'>): number {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_VOLUME;
    const parsed: unknown = JSON.parse(raw);
    const value = (parsed as { volume?: unknown } | null)?.volume;
    if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_VOLUME;
    return Math.min(100, Math.max(0, Math.round(value)));
  } catch {
    return DEFAULT_VOLUME;
  }
}

function persist(volume: number): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ volume }));
  } catch {
    // Settings that cannot be saved still apply for this session.
  }
}

interface SettingsState {
  volume: number;
  setVolume: (volume: number) => void;
}

export const useSettings = create<SettingsState>((set) => ({
  volume: typeof window === 'undefined' ? DEFAULT_VOLUME : readVolume(window.localStorage),
  setVolume: (volume) => {
    persist(volume);
    set({ volume });
  },
}));
