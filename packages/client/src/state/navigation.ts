import { create } from 'zustand';
import { ROUTES } from '@/routes';

/** Screens are a tree, and every back button names where it goes:
 *
 *  ```
 *  menu ─┬─ new game ── pack
 *        ├─ join ── room ── pack
 *        ├─ editor
 *        ├─ profile
 *        └─ settings
 *  ```
 *
 *  Nothing calls the browser's history to go back. History is where the person has been,
 *  which is not the same thing as where this screen sits, and the two disagree exactly
 *  when it matters — after a redirect, or after leaving a room.
 *
 *  Settings and the pack inspector open from several places, so those two remember which
 *  screen sent them, explicitly, rather than guessing.
 */
interface NavigationState {
  openedFrom: Record<string, string>;
  /** Remembers where a screen was opened from, for its back button. */
  rememberOpener: (route: string, from: string) => void;
  backFrom: (route: string) => string;
}

export const useNavigation = create<NavigationState>((set, get) => ({
  openedFrom: {},
  rememberOpener: (route, from) =>
    set((state) => ({ openedFrom: { ...state.openedFrom, [route]: from } })),
  backFrom: (route) => get().openedFrom[route] ?? ROUTES.entry,
}));
