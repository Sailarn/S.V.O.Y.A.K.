import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { opensPack, packKeyOf } from './packKey.ts';

const PACK = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);

describe('packKeyOf', () => {
  beforeEach(() => {
    process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-pack-key-'));
  });

  it('gives a pack the same key every time, and another pack another', () => {
    const first = packKeyOf(PACK);

    const again = packKeyOf(PACK);

    expect(again).toBe(first);
    expect(packKeyOf(OTHER)).not.toBe(first);
  });

  it('opens only the pack it was made for', () => {
    const key = packKeyOf(PACK);

    expect(opensPack(PACK, key)).toBe(true);
    expect(opensPack(OTHER, key)).toBe(false);
    expect(opensPack(PACK, undefined)).toBe(false);
  });
});
