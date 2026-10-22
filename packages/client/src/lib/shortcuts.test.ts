import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYS, withKey } from '@/lib/keyBindings';
import { type KeyPress, shortcutFor } from '@/lib/shortcuts';

const plain: KeyPress = {
  code: 'Space',
  repeat: false,
  withModifier: false,
  inField: false,
};

describe('shortcutFor', () => {
  it('names the shortcut a key belongs to, when one button holds it', () => {
    const held = new Map([['buzz', 1] as const]);

    expect(shortcutFor(plain, held, DEFAULT_KEYS)).toBe('buzz');
  });

  it('knows a shortcut by any of its keys', () => {
    const held = new Map([['right', 1] as const]);

    expect(shortcutFor({ ...plain, code: 'NumpadAdd' }, held, DEFAULT_KEYS)).toBe('right');
    expect(shortcutFor({ ...plain, code: 'Equal' }, held, DEFAULT_KEYS)).toBe('right');
  });

  it('does nothing when no button on screen holds the key', () => {
    expect(shortcutFor(plain, new Map(), DEFAULT_KEYS)).toBeNull();
  });

  it('does nothing when two buttons hold the same key, rather than guess', () => {
    const held = new Map([['right', 2] as const]);

    expect(shortcutFor({ ...plain, code: 'Equal' }, held, DEFAULT_KEYS)).toBeNull();
  });

  it('leaves typing alone', () => {
    const held = new Map([['buzz', 1] as const]);

    expect(shortcutFor({ ...plain, inField: true }, held, DEFAULT_KEYS)).toBeNull();
  });

  it('ignores a held-down key repeating, and keys pressed with Ctrl, Alt or Cmd', () => {
    const held = new Map([['buzz', 1] as const]);

    expect(shortcutFor({ ...plain, repeat: true }, held, DEFAULT_KEYS)).toBeNull();
    expect(shortcutFor({ ...plain, withModifier: true }, held, DEFAULT_KEYS)).toBeNull();
  });
});

describe('rebound keys', () => {
  it('presses an action by the key it was given', () => {
    const keys = withKey(DEFAULT_KEYS, 'buzz', 'KeyB');
    const held = new Map([['buzz', 1] as const]);

    expect(shortcutFor({ ...plain, code: 'KeyB' }, held, keys)).toBe('buzz');
    expect(shortcutFor(plain, held, keys)).toBeNull();
  });

  it('takes a key from the action that had it', () => {
    const keys = withKey(DEFAULT_KEYS, 'pass', 'Space');

    expect(keys.pass).toEqual(['Space']);
    expect(keys.buzz).toEqual([]);
  });
});
