import { describe, expect, it } from 'vitest';
import { freeName, sha256Hex } from '@/lib/editor/media';

describe('sha256Hex', () => {
  it('hashes as SIGame writes it in a pack: SHA-256, upper-case hex', async () => {
    expect(await sha256Hex(new Blob(['abc']))).toBe(
      'BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD',
    );
  });
});

describe('freeName', () => {
  it('keeps a name nobody has', () => {
    expect(freeName('boat.png', new Set(['cat.png']))).toBe('boat.png');
  });

  it('numbers a taken name, before its extension', () => {
    expect(freeName('boat.png', new Set(['boat.png', 'boat (2).png']))).toBe('boat (3).png');
  });

  it('numbers a name without an extension', () => {
    expect(freeName('notes', new Set(['notes']))).toBe('notes (2)');
  });
});
