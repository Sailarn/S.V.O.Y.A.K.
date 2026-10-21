import { describe, expect, it } from 'vitest';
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

    expect(shortcutFor(plain, held)).toBe('buzz');
  });

  it('knows a shortcut by any of its keys', () => {
    const held = new Map([['right', 1] as const]);

    expect(shortcutFor({ ...plain, code: 'NumpadAdd' }, held)).toBe('right');
    expect(shortcutFor({ ...plain, code: 'Equal' }, held)).toBe('right');
  });

  it('does nothing when no button on screen holds the key', () => {
    expect(shortcutFor(plain, new Map())).toBeNull();
  });

  it('does nothing when two buttons hold the same key, rather than guess', () => {
    const held = new Map([['right', 2] as const]);

    expect(shortcutFor({ ...plain, code: 'Equal' }, held)).toBeNull();
  });

  it('leaves typing alone', () => {
    const held = new Map([['buzz', 1] as const]);

    expect(shortcutFor({ ...plain, inField: true }, held)).toBeNull();
  });

  it('ignores a held-down key repeating, and keys pressed with Ctrl, Alt or Cmd', () => {
    const held = new Map([['buzz', 1] as const]);

    expect(shortcutFor({ ...plain, repeat: true }, held)).toBeNull();
    expect(shortcutFor({ ...plain, withModifier: true }, held)).toBeNull();
  });
});
