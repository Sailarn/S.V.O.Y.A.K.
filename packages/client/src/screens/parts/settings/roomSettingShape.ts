import type { GameRules } from '@svoyak/protocol';

/** The shape of a room setting: what the host sets, the tabs it is drawn under, and how one
 *  setting is read and written. The settings themselves are in `roomSettings.ts`. */

/** Everything about a room that the host sets: its rules, and the way into it. */
export interface RoomSettings {
  rules: GameRules;
  password: string;
  listed: boolean;
  /** As typed — empty for none. */
  voiceLink: string;
}

/** What one setting changes, in the shape both the new-game draft and the host's live
 *  messages take apart. */
export type RoomSettingsChange = Partial<Omit<RoomSettings, 'rules'>> & {
  rules?: Partial<GameRules>;
};

/** The new-game form's tabs, SIGame's way: the game itself, the way in, the rules, the
 *  clocks, and the sound. The host's live settings use the same ones. */
export const SETTINGS_TABS = [
  { tab: 'game', label: 'newGame.tabs.game' },
  { tab: 'access', label: 'newGame.tabs.access' },
  { tab: 'rules', label: 'newGame.tabs.rules' },
  { tab: 'time', label: 'newGame.tabs.time' },
  { tab: 'sound', label: 'newGame.tabs.sound' },
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number]['tab'];

interface Common {
  id: string;
  /** Which tab it is drawn under. */
  tab: SettingsTab;
  /** Translation keys. */
  label: string;
  hint?: string;
  /** Can be changed while the game runs, from the host's tools (D-57, D-152). */
  live: boolean;
  /** Drawn only when this says so — the seconds of a false start only when it is on. */
  shownWhen?: (settings: RoomSettings) => boolean;
}

export type RoomSetting =
  | (Common & {
      control: 'switch';
      read: (settings: RoomSettings) => boolean;
      write: (value: boolean) => RoomSettingsChange;
    })
  | (Common & {
      control: 'slider';
      /** Translation key for the unit after the value; seconds when absent. */
      suffix?: string;
      min: number;
      max: number;
      step: number;
      read: (settings: RoomSettings) => number;
      write: (value: number) => RoomSettingsChange;
    })
  | (Common & {
      control: 'text';
      maxLength: number;
      placeholder?: string;
      /** A translation key for what is wrong with the text, or null when it is fine. */
      problem?: (text: string) => string | null;
      read: (settings: RoomSettings) => string;
      write: (value: string) => RoomSettingsChange;
    });
