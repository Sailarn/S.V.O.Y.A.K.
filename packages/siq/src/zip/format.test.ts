import { describe, expect, it } from 'vitest';
import { crc32, dosDateTime } from './format.ts';

describe('crc32', () => {
  it('gives the standard check value for "123456789"', () => {
    const bytes = new TextEncoder().encode('123456789');

    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  it('gives 0 for nothing', () => {
    expect(crc32(new Uint8Array(0))).toBe(0);
  });
});

describe('dosDateTime', () => {
  it('packs a local date and time the way zip stores them, seconds halved', () => {
    const moment = new Date(2026, 9, 8, 14, 30, 11);

    expect(dosDateTime(moment)).toEqual({
      time: (14 << 11) | (30 << 5) | 5,
      date: ((2026 - 1980) << 9) | (10 << 5) | 8,
    });
  });
});
