import { DEFAULT_SOUND_MAP, type GameRules, type PackUploadResult } from '@svoyak/protocol';
import { create } from 'zustand';
import type { RulesPreset } from '@/lib/rulesPresetFile';
import { ServerBusy } from '@/net/serverBusy';
import { uploadPack } from '@/net/uploadPack';
import { type RoomSettingsChange, voiceLinkProblem } from '@/screens/parts/settings/roomSettings';
import { rememberPackKey } from '@/state/packKeys';

export const DEFAULT_RULES: GameRules = {
  thinkSeconds: 25,
  answerSeconds: 25,
  falseStart: true,
  falseStartSeconds: 3,
  penalty: true,
  automatic: false,
  watchersOnlySound: false,
  finalForEveryone: false,
  finalAllThemes: false,
  numberHint: false,
  fallingPrice: false,
  buzzerMode: 'first',
  gameMode: 'classic',
  appeals: true,
  autoPause: true,
  soundMap: DEFAULT_SOUND_MAP,
};

export const PLAYER_LIMITS = { min: 2, max: 10, default: 4 } as const;

/** `uploading` and `reading` are the two halves of choosing a pack: the file going up,
 *  then the server making sense of it. `busy` is the server turning it away for now. */
export type PackStatus = 'none' | 'uploading' | 'reading' | 'ready' | 'failed' | 'busy';

export type CreationStatus = 'idle' | 'creating' | 'failed' | 'busy';

interface NewGameState {
  name: string;
  password: string;
  /** In the join screen's list; private — by link or PIN only — by default (D-152). */
  listed: boolean;
  /** As typed; empty for none. */
  voiceLink: string;
  players: number;
  rules: GameRules;

  packStatus: PackStatus;
  /** 0–1 while the file is going up. */
  packProgress: number;
  pack: PackUploadResult | null;
  packError: string;

  status: CreationStatus;

  setName: (name: string) => void;
  setPlayers: (players: number) => void;
  /** One of the room's settings, as the settings fields hand it over. */
  applySettings: (change: RoomSettingsChange) => void;
  /** Every rule back to its default; the sounds stay the device's own. */
  resetRules: () => void;
  /** A preset from a file: the default rules with the preset's on top, and its players. */
  applyPreset: (preset: RulesPreset) => void;
  choosePack: (file: File) => Promise<void>;
  clearPack: () => void;
  setStatus: (status: CreationStatus) => void;
  reset: () => void;
}

const EMPTY = {
  name: '',
  password: '',
  listed: false,
  voiceLink: '',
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
  setPlayers: (players) => set({ players }),
  applySettings: ({ rules, ...access }) =>
    set((state) => ({ ...access, rules: { ...state.rules, ...rules } })),
  resetRules: () =>
    set((state) => ({ rules: { ...DEFAULT_RULES, soundMap: state.rules.soundMap } })),
  applyPreset: (preset) =>
    set((state) => ({
      players: preset.players ?? state.players,
      rules: { ...DEFAULT_RULES, ...preset.rules, soundMap: state.rules.soundMap },
    })),

  choosePack: async (file) => {
    set({ packStatus: 'uploading', packProgress: 0, pack: null, packError: '', status: 'idle' });
    const upload = uploadPack(file, (fraction) => {
      // The server still has to read the pack after the last byte arrives.
      set({ packProgress: fraction, packStatus: fraction >= 1 ? 'reading' : 'uploading' });
    });

    try {
      const pack = await upload.done;
      rememberPackKey(pack.packId, pack.packKey);
      set({ pack, packStatus: 'ready', packProgress: 1 });
    } catch (error) {
      set({
        packStatus: error instanceof ServerBusy ? 'busy' : 'failed',
        packError: error instanceof Error ? error.message : '',
        pack: null,
      });
    }
  },

  clearPack: () => set({ packStatus: 'none', pack: null, packProgress: 0, packError: '' }),
  setStatus: (status) => set({ status }),
  reset: () => set(EMPTY),
}));

/** Whether every rule is at its default — the sounds aside, which are the device's own. */
export function rulesAreDefault(rules: GameRules): boolean {
  const { soundMap: _sounds, ...chosen } = rules;
  const { soundMap: _defaultSounds, ...defaults } = DEFAULT_RULES;
  return Object.entries(defaults).every(
    ([rule, value]) => chosen[rule as keyof typeof chosen] === value,
  );
}

/** Everything the server will need to open the room, once it can: a pack, a name, and a
 *  voice link it would accept, if there is one. */
export function isReadyToCreate(state: Pick<NewGameState, 'name' | 'pack' | 'voiceLink'>): boolean {
  return (
    state.pack !== null && state.name.trim() !== '' && voiceLinkProblem(state.voiceLink) === null
  );
}
