import type { PackUploadResult } from '@svoyak/protocol';
import { create } from 'zustand';
import { uploadPack } from '@/net/uploadPack';

/** What the host chose before a room exists. Only the few rules the game actually needs
 *  at this point: the rest of SIGame's set arrives with the engine that reads them. */
export interface GameRules {
  /** Seconds a player has to answer once they hold the floor. */
  answerSeconds: number;
  /** Pressing before the buzzers open costs you the question. */
  falseStart: boolean;
  /** A wrong answer subtracts the cell's value. */
  penalty: boolean;
  /** The game moves itself instead of waiting for the host to continue (D-30). */
  automatic: boolean;
}

export const DEFAULT_RULES: GameRules = {
  answerSeconds: 25,
  falseStart: true,
  penalty: true,
  automatic: false,
};

export const PLAYER_LIMITS = { min: 2, max: 10, default: 4 } as const;

/** `uploading` and `reading` are the two halves of choosing a pack: the file going up,
 *  then the server making sense of it. */
export type PackStatus = 'none' | 'uploading' | 'reading' | 'ready' | 'failed';

export type CreationStatus = 'idle' | 'creating' | 'unavailable';

interface NewGameState {
  name: string;
  password: string;
  players: number;
  rules: GameRules;

  packStatus: PackStatus;
  /** 0–1 while the file is going up. */
  packProgress: number;
  pack: PackUploadResult | null;
  packError: string;

  status: CreationStatus;

  setName: (name: string) => void;
  setPassword: (password: string) => void;
  setPlayers: (players: number) => void;
  setRule: <K extends keyof GameRules>(rule: K, value: GameRules[K]) => void;
  choosePack: (file: File) => Promise<void>;
  clearPack: () => void;
  setStatus: (status: CreationStatus) => void;
  reset: () => void;
}

const EMPTY = {
  name: '',
  password: '',
  players: PLAYER_LIMITS.default,
  rules: DEFAULT_RULES,
  packStatus: 'none',
  packProgress: 0,
  pack: null,
  packError: '',
  status: 'idle',
} satisfies Partial<NewGameState>;

export const useNewGame = create<NewGameState>((set) => ({
  ...EMPTY,
  setName: (name) => set({ name }),
  setPassword: (password) => set({ password }),
  setPlayers: (players) => set({ players }),
  setRule: (rule, value) => set((state) => ({ rules: { ...state.rules, [rule]: value } })),

  choosePack: async (file) => {
    set({ packStatus: 'uploading', packProgress: 0, pack: null, packError: '', status: 'idle' });
    const upload = uploadPack(file, (fraction) => {
      // The server still has to read the pack after the last byte arrives.
      set({ packProgress: fraction, packStatus: fraction >= 1 ? 'reading' : 'uploading' });
    });

    try {
      const pack = await upload.done;
      set({ pack, packStatus: 'ready', packProgress: 1 });
    } catch (error) {
      set({
        packStatus: 'failed',
        packError: error instanceof Error ? error.message : '',
        pack: null,
      });
    }
  },

  clearPack: () => set({ packStatus: 'none', pack: null, packProgress: 0, packError: '' }),
  setStatus: (status) => set({ status }),
  reset: () => set(EMPTY),
}));

/** Everything the server will need to open the room, once it can. */
export function isReadyToCreate(state: Pick<NewGameState, 'name' | 'pack'>): boolean {
  return state.pack !== null && state.name.trim() !== '';
}
