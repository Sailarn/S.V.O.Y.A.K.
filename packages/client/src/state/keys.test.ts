import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYS } from '@/lib/keyBindings';
import { KEYS_KEY, readKeys } from '@/state/keys';

const storageWith = (value: string | null) => ({
  getItem: (key: string) => (key === KEYS_KEY ? value : null),
});

describe('readKeys', () => {
  it('starts from the default keys', () => {
    expect(readKeys(storageWith(null))).toEqual(DEFAULT_KEYS);
  });

  it('keeps the keys this device set, and the default for anything malformed', () => {
    const kept = JSON.stringify({ buzz: ['KeyB'], pass: 'Slash', jump: ['KeyJ'] });

    expect(readKeys(storageWith(kept))).toEqual({ ...DEFAULT_KEYS, buzz: ['KeyB'] });
  });

  it('falls back to the defaults on a broken value', () => {
    expect(readKeys(storageWith('{not json'))).toEqual(DEFAULT_KEYS);
  });
});
