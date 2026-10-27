import { describe, expect, it } from 'vitest';
import { writeRulesPreset } from '@/lib/rulesPresetFile';
import { DEFAULT_RULES } from '@/state/newGame';
import { RULE_PRESETS_KEY, readKeptPresets } from '@/state/rulePresets';

const storageWith = (value: unknown) => ({
  getItem: (key: string) => (key === RULE_PRESETS_KEY ? JSON.stringify(value) : null),
});

describe('readKeptPresets', () => {
  it('reads each kept preset as its file is read', () => {
    const friday = writeRulesPreset({ name: 'Friday', players: 6, rules: DEFAULT_RULES });

    const [kept] = readKeptPresets(storageWith([friday]));

    expect(kept?.name).toBe('Friday');
    expect(kept?.preset.players).toBe(6);
  });

  it('leaves out anything that is not a named preset', () => {
    const unnamed = writeRulesPreset({ players: 4, rules: DEFAULT_RULES });

    expect(readKeptPresets(storageWith([unnamed, 'junk', 7]))).toEqual([]);
    expect(readKeptPresets(storageWith({ not: 'a list' }))).toEqual([]);
  });
});
