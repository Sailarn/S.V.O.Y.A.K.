import { create } from 'zustand';
import { DEFAULT_KEYS, type KeyBindings, SHORTCUTS, withKey } from '@/lib/keyBindings';

/** This device's keys for the game's actions (D-179), changed in Settings on a computer. */
export const KEYS_KEY = 'svoyak.keys';

/** The keys kept on this device; any action missing or malformed keeps its default. */
export function readKeys(storage: Pick<Storage, 'getItem'>): KeyBindings {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(KEYS_KEY) ?? '{}');
    const kept = typeof parsed === 'object' && parsed !== null ? parsed : {};
    return Object.fromEntries(
      SHORTCUTS.map((action) => {
        const codes: unknown = (kept as Record<string, unknown>)[action];
        const valid =
          Array.isArray(codes) && codes.every((code) => typeof code === 'string') ? codes : null;
        return [action, valid ?? DEFAULT_KEYS[action]];
      }),
    ) as KeyBindings;
  } catch {
    return DEFAULT_KEYS;
  }
}

function keep(keys: KeyBindings): void {
  try {
    window.localStorage.setItem(KEYS_KEY, JSON.stringify(keys));
  } catch {
    // The keys still work until the page is closed.
  }
}

function initialKeys(): KeyBindings {
  try {
    return readKeys(window.localStorage);
  } catch {
    return DEFAULT_KEYS;
  }
}

interface KeysState {
  keys: KeyBindings;
  bind: (action: (typeof SHORTCUTS)[number], code: string) => void;
  resetKeys: () => void;
}

export const useKeys = create<KeysState>((set, get) => ({
  keys: initialKeys(),
  bind: (action, code) => {
    const keys = withKey(get().keys, action, code);
    keep(keys);
    set({ keys });
  },
  resetKeys: () => {
    keep(DEFAULT_KEYS);
    set({ keys: DEFAULT_KEYS });
  },
}));
