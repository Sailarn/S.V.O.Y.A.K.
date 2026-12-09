import { describe, expect, it } from 'vitest';
import { packKeyFor, rememberPackKey } from '@/state/packKeys';

describe('rememberPackKey', () => {
  it('keeps the key for the pack it was given for', () => {
    rememberPackKey('a'.repeat(64), 'key-a');

    const key = packKeyFor('a'.repeat(64));

    expect(key).toBe('key-a');
  });

  it('has none for a pack this browser never uploaded', () => {
    const key = packKeyFor('c'.repeat(64));

    expect(key).toBeNull();
  });
});
