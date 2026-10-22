import { create } from 'zustand';
import { type RulesPreset, readRulesPreset, writeRulesPreset } from '@/lib/rulesPresetFile';
import { DEFAULT_RULES } from '@/state/newGame';

/** The rule presets this browser has saved or loaded (D-182), newest first, each kept as the
 *  very text of its file — so a kept one is read exactly as a file is, unknown rules left out. */
export const RULE_PRESETS_KEY = 'svoyak.rulePresets';
const PRESETS_KEPT = 20;

export interface KeptPreset {
  name: string;
  preset: RulesPreset;
}

export function readKeptPresets(storage: Pick<Storage, 'getItem'>): KeptPreset[] {
  try {
    const texts: unknown = JSON.parse(storage.getItem(RULE_PRESETS_KEY) ?? '[]');
    if (!Array.isArray(texts)) return [];
    return texts.flatMap((text) => {
      const read = typeof text === 'string' ? readRulesPreset(text) : 'notAPreset';
      if (typeof read === 'string' || !read.preset.name) return [];
      return [{ name: read.preset.name, preset: read.preset }];
    });
  } catch {
    return [];
  }
}

function keep(presets: KeptPreset[]): void {
  const texts = presets.map(({ name, preset }) =>
    writeRulesPreset({
      name,
      ...(preset.players === undefined ? {} : { players: preset.players }),
      rules: { ...DEFAULT_RULES, ...preset.rules },
    }),
  );
  try {
    window.localStorage.setItem(RULE_PRESETS_KEY, JSON.stringify(texts));
  } catch {
    // Kept for as long as the page is open; the file is still the host's.
  }
}

function initialPresets(): KeptPreset[] {
  try {
    return readKeptPresets(window.localStorage);
  } catch {
    return [];
  }
}

interface RulePresetsState {
  presets: KeptPreset[];
  /** Keeps a preset under its name, in place of one by the same name. */
  remember: (kept: KeptPreset) => void;
  forget: (name: string) => void;
}

export const useRulePresets = create<RulePresetsState>((set, get) => ({
  presets: initialPresets(),
  remember: (kept) => {
    const presets = [kept, ...get().presets.filter((other) => other.name !== kept.name)].slice(
      0,
      PRESETS_KEPT,
    );
    keep(presets);
    set({ presets });
  },
  forget: (name) => {
    const presets = get().presets.filter((other) => other.name !== name);
    keep(presets);
    set({ presets });
  },
}));
