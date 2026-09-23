import { create } from 'zustand';

interface BoardEditingState {
  /** The host has the board open for editing: a cell tapped comes back or goes away
   *  instead of opening. Only ever true on the host's own screen. */
  editing: boolean;
  setEditing: (editing: boolean) => void;
}

export const useBoardEditing = create<BoardEditingState>((set) => ({
  editing: false,
  setEditing: (editing) => set({ editing }),
}));
