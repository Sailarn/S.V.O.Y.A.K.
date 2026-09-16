import { describe, expect, it, vi } from 'vitest';
import { ACCOUNT_KEY, readAccount, writeAccount } from '@/state/account.ts';

function storageWith(value: string | null) {
  return { getItem: vi.fn(() => value) };
}

describe('readAccount', () => {
  it('reads a stored profile', () => {
    const stored = JSON.stringify({ name: 'Оксана', pic: null, lang: 'uk' });
    expect(readAccount(storageWith(stored))).toEqual({ name: 'Оксана', pic: null, lang: 'uk' });
  });

  it('treats a nameless, empty or broken record as no profile', () => {
    expect(readAccount(storageWith(null))).toBeNull();
    expect(readAccount(storageWith('{ not json'))).toBeNull();
    expect(readAccount(storageWith('"just a string"'))).toBeNull();
    expect(readAccount(storageWith(JSON.stringify({ name: '   ' })))).toBeNull();
  });

  it('falls back to English when the stored language is unknown', () => {
    const stored = JSON.stringify({ name: 'Alex', lang: 'pl' });
    expect(readAccount(storageWith(stored))?.lang).toBe('en');
  });

  it('survives storage that throws, as in a private window', () => {
    const storage = {
      getItem: vi.fn(() => {
        throw new Error('denied');
      }),
    };
    expect(readAccount(storage)).toBeNull();
  });
});

describe('writeAccount', () => {
  it('stores the profile under the agreed key', () => {
    const setItem = vi.fn();
    writeAccount({ setItem }, { name: 'Alex', pic: null, lang: 'en' });
    expect(setItem).toHaveBeenCalledWith(
      ACCOUNT_KEY,
      JSON.stringify({ name: 'Alex', pic: null, lang: 'en' }),
    );
  });

  it('does not throw when storage refuses', () => {
    const setItem = vi.fn(() => {
      throw new Error('quota');
    });
    expect(() => writeAccount({ setItem }, { name: 'Alex', pic: null, lang: 'en' })).not.toThrow();
  });
});
