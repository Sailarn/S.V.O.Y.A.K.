import { create } from 'zustand';

/** What the host has open for editing on their own screen: the board (a tapped cell comes
 *  back or goes away instead of opening), or the seats' scores (each becomes an input).
 *  One at a time; never anyone else's screen. */
export type HostEditing = 'board' | 'scores';

interface HostEditingState {
  editing: HostEditing | null;
  setEditing: (editing: HostEditing | null) => void;
}

export const useHostEditing = create<HostEditingState>((set) => ({
  editing: null,
  setEditing: (editing) => set({ editing }),
}));
