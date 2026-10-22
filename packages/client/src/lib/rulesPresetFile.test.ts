import { describe, expect, it } from 'vitest';
import { type RulesPreset, readRulesPreset, writeRulesPreset } from '@/lib/rulesPresetFile';
import { DEFAULT_RULES } from '@/state/newGame';

const chosen = { ...DEFAULT_RULES, thinkSeconds: 40, gameMode: 'turns' } as const;
const { soundMap: _sounds, ...chosenRules } = chosen;
const preset: RulesPreset = { players: 6, rules: chosenRules };

describe('writeRulesPreset', () => {
  it('writes the players and the rules, never the sounds', () => {
    const written = JSON.parse(writeRulesPreset({ players: 6, rules: DEFAULT_RULES }));

    expect(written.players).toBe(6);
    expect(written.rules.thinkSeconds).toBe(DEFAULT_RULES.thinkSeconds);
    expect(written.rules).not.toHaveProperty('soundMap');
  });
});

describe('readRulesPreset', () => {
  it('reads back what it wrote, with nothing left out', () => {
    expect(readRulesPreset(writeRulesPreset({ players: 6, rules: chosen }))).toEqual({
      preset,
      ignored: 0,
    });
  });

  it('leaves out what it does not know or will not take, and counts it', () => {
    const file = JSON.stringify({
      players: 99,
      rules: { thinkSeconds: 40, answerSeconds: 'long', jokers: true, soundMap: {} },
      theme: 'dark',
    });

    expect(readRulesPreset(file)).toEqual({ preset: { rules: { thinkSeconds: 40 } }, ignored: 5 });
  });

  it('keeps the name it was given, trimmed', () => {
    const file = writeRulesPreset({ name: '  Friday quiz ', players: 4, rules: DEFAULT_RULES });

    expect(readRulesPreset(file)).toMatchObject({ preset: { name: 'Friday quiz' }, ignored: 0 });
  });

  it('takes a file with only some of the rules', () => {
    expect(readRulesPreset('{"rules":{"penalty":false}}')).toEqual({
      preset: { rules: { penalty: false } },
      ignored: 0,
    });
  });

  it('refuses a file that is not a preset at all', () => {
    expect(readRulesPreset('not json')).toBe('notAPreset');
    expect(readRulesPreset('[1, 2]')).toBe('notAPreset');
    expect(readRulesPreset('{"rules": 5}')).toBe('notAPreset');
    expect(readRulesPreset('{"format": 1, "sounds": []}')).toBe('notAPreset');
  });
});
