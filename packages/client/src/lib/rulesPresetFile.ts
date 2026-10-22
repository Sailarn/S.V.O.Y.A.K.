import { CreateRoom, GameRules } from '@svoyak/protocol';

/** The rules a preset carries: every one but the sounds, which are the device's own and
 *  travel in their own file. */
export type PresetRules = Omit<GameRules, 'soundMap'>;

/** A new game's settings kept in a file of the host's own (D-174): how many players, and
 *  the rules. Read back, any of it may be missing. */
export interface RulesPreset {
  players?: number;
  rules: Partial<PresetRules>;
}

/** A preset read from a file, and how many of the file's settings were left out: unknown
 *  to this version of the game, or a value it does not take. */
export interface ReadPreset {
  preset: RulesPreset;
  ignored: number;
}

export type PresetRefusal = 'notAPreset';

export const RULES_PRESET_FORMAT = 1;
/** Far above any preset this game writes; a larger file is not one. */
export const MAX_PRESET_BYTES = 64 * 1024;

const PRESET_RULES = Object.keys(GameRules.shape).filter((rule) => rule !== 'soundMap');

export function writeRulesPreset(preset: { players: number; rules: GameRules }): string {
  const { soundMap: _sounds, ...rules } = preset.rules;
  return JSON.stringify({ format: RULES_PRESET_FORMAT, players: preset.players, rules }, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Every rule of `written` the game knows and takes, each checked on its own, so one odd
 *  value costs that rule only — and how many were left out. */
function takeRules(written: Record<string, unknown>): {
  rules: Partial<PresetRules>;
  ignored: number;
} {
  const taken = Object.entries(written).filter(
    ([rule, value]) =>
      PRESET_RULES.includes(rule) &&
      value !== undefined &&
      GameRules.shape[rule as keyof PresetRules].safeParse(value).success,
  );
  return {
    rules: Object.fromEntries(taken) as Partial<PresetRules>,
    ignored: Object.keys(written).length - taken.length,
  };
}

/** A preset read from a file's text. What the game does not know or take is left out and
 *  counted, never applied; a file with no rules to read is not a preset. */
export function readRulesPreset(text: string): ReadPreset | PresetRefusal {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return 'notAPreset';
  }
  if (!isRecord(file) || !isRecord(file.rules)) return 'notAPreset';

  const { format: _format, players, rules: written, ...unknown } = file;
  const { rules, ignored } = takeRules(written);
  const playersTaken = CreateRoom.shape.players.safeParse(players);
  const playersIgnored = players !== undefined && !playersTaken.success ? 1 : 0;
  return {
    preset: playersTaken.success ? { players: playersTaken.data, rules } : { rules },
    ignored: ignored + playersIgnored + Object.keys(unknown).length,
  };
}
