import { type GameRules, PASSWORD_MAX, READING_SPEED, VoiceLink } from '@svoyak/protocol';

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

/** The table's think and answer times (D-30), in seconds. */
const ANSWER_SECONDS_RANGE = { min: 5, max: 60, step: 5 } as const;

/** How long an early press locks a button (D-69), in seconds. */
const FALSE_START_SECONDS_RANGE = { min: 1, max: 10, step: 1 } as const;

/** The rules that are a plain on/off. */
type SwitchRule = {
  [Rule in keyof GameRules]-?: NonNullable<GameRules[Rule]> extends boolean ? Rule : never;
}[keyof GameRules];

/** A rule drawn as a switch under its own `newGame.<rule>` words; `absent` is what a rule the
 *  pack's defaults leave out means. */
function ruleSwitch(
  rule: SwitchRule,
  { tab, live, absent = false }: { tab: SettingsTab; live: boolean; absent?: boolean },
): RoomSetting {
  return {
    id: rule,
    tab,
    label: `newGame.${rule}`,
    hint: `newGame.${rule}Hint`,
    live,
    control: 'switch',
    read: (settings) => settings.rules[rule] ?? absent,
    write: (value) => ({ rules: { [rule]: value } }),
  };
}

/** Whether a voice link as typed would be accepted: empty, or an `https:` address. */
export function voiceLinkProblem(text: string): string | null {
  if (text.trim() === '') return null;
  return VoiceLink.safeParse(text).success ? null : 'newGame.voiceLinkInvalid';
}

/** Every room setting, in the order the forms show them — the one place a setting is
 *  described: its control, its words, its limits, and whether it can change mid-game. The
 *  new-game form draws them all; the host's tools draw the live ones. */
export const ROOM_SETTINGS: readonly RoomSetting[] = [
  {
    id: 'password',
    tab: 'access',
    label: 'newGame.password',
    hint: 'newGame.passwordHint',
    live: true,
    control: 'text',
    maxLength: PASSWORD_MAX,
    read: (settings) => settings.password,
    write: (password) => ({ password }),
  },
  {
    id: 'listed',
    tab: 'access',
    label: 'newGame.listed',
    hint: 'newGame.listedHint',
    live: true,
    control: 'switch',
    read: (settings) => settings.listed,
    write: (listed) => ({ listed }),
  },
  {
    id: 'voiceLink',
    tab: 'access',
    label: 'newGame.voiceLink',
    hint: 'newGame.voiceLinkHint',
    live: true,
    control: 'text',
    maxLength: 300,
    placeholder: 'https://discord.gg/…',
    problem: voiceLinkProblem,
    read: (settings) => settings.voiceLink,
    write: (voiceLink) => ({ voiceLink }),
  },
  {
    id: 'gameMode',
    tab: 'rules',
    label: 'newGame.turnTaking',
    hint: 'newGame.turnTakingHint',
    live: false,
    control: 'switch',
    read: (settings) => settings.rules.gameMode === 'turns',
    write: (turns) => ({ rules: { gameMode: turns ? 'turns' : 'classic' } }),
  },
  {
    id: 'thinkSeconds',
    tab: 'time',
    label: 'newGame.thinkTime',
    hint: 'newGame.thinkTimeHint',
    live: false,
    control: 'slider',
    ...ANSWER_SECONDS_RANGE,
    read: (settings) => settings.rules.thinkSeconds,
    write: (thinkSeconds) => ({ rules: { thinkSeconds } }),
  },
  {
    id: 'answerSeconds',
    tab: 'time',
    label: 'newGame.answerTime',
    live: false,
    control: 'slider',
    ...ANSWER_SECONDS_RANGE,
    read: (settings) => settings.rules.answerSeconds,
    write: (answerSeconds) => ({ rules: { answerSeconds } }),
  },
  ruleSwitch('falseStart', { tab: 'time', live: true }),
  {
    id: 'falseStartSeconds',
    tab: 'time',
    label: 'newGame.falseStartSeconds',
    live: true,
    control: 'slider',
    ...FALSE_START_SECONDS_RANGE,
    shownWhen: (settings) => settings.rules.falseStart,
    read: (settings) => settings.rules.falseStartSeconds,
    write: (falseStartSeconds) => ({ rules: { falseStartSeconds } }),
  },
  ruleSwitch('partialText', { tab: 'time', live: false }),
  {
    id: 'readingSpeed',
    tab: 'time',
    label: 'newGame.readingSpeed',
    hint: 'newGame.readingSpeedHint',
    live: false,
    control: 'slider',
    suffix: 'newGame.charsPerSecond',
    min: READING_SPEED.min,
    max: READING_SPEED.max,
    step: 1,
    shownWhen: (settings) => settings.rules.partialText === true,
    read: (settings) => settings.rules.readingSpeed ?? READING_SPEED.standard,
    write: (readingSpeed) => ({ rules: { readingSpeed } }),
  },
  {
    id: 'buzzerMode',
    tab: 'rules',
    label: 'newGame.randomBuzzer',
    hint: 'newGame.randomBuzzerHint',
    live: false,
    control: 'switch',
    read: (settings) => settings.rules.buzzerMode === 'random',
    write: (random) => ({ rules: { buzzerMode: random ? 'random' : 'first' } }),
  },
  ruleSwitch('penalty', { tab: 'rules', live: false }),
  ruleSwitch('appeals', { tab: 'rules', live: false, absent: true }),
  ruleSwitch('automatic', { tab: 'rules', live: false }),
  ruleSwitch('finalForEveryone', { tab: 'rules', live: false }),
  ruleSwitch('finalAllThemes', { tab: 'rules', live: false }),
  ruleSwitch('autoPause', { tab: 'rules', live: true }),
  ruleSwitch('watchersOnlySound', { tab: 'sound', live: true }),
];

/** The settings a form draws: every one on the new-game form, the live ones in a running
 *  game's — each only while it applies. */
export function settingsShown(settings: RoomSettings, mode: 'draft' | 'live'): RoomSetting[] {
  return ROOM_SETTINGS.filter(
    (setting) => (mode === 'draft' || setting.live) && (setting.shownWhen?.(settings) ?? true),
  );
}

/** The tabs a running game's settings have anything under. */
export function liveTabs(): (typeof SETTINGS_TABS)[number][] {
  return SETTINGS_TABS.filter(({ tab }) =>
    ROOM_SETTINGS.some((setting) => setting.live && setting.tab === tab),
  );
}
