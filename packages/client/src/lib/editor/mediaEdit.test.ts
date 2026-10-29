import { describe, expect, it } from 'vitest';
import { formatTime, parseTime, partName } from '@/lib/editor/mediaEdit';

describe('formatTime', () => {
  it('writes minutes, seconds and tenths', () => {
    expect([formatTime(0), formatTime(65_340), formatTime(600_000)]).toEqual([
      '0:00.0',
      '1:05.3',
      '10:00.0',
    ]);
  });
});

describe('parseTime', () => {
  it('reads minutes and seconds, seconds alone, and a comma for the point', () => {
    expect(['1:05.3', '65.3', '65', '0:07,5'].map(parseTime)).toEqual([
      65_300, 65_300, 65_000, 7500,
    ]);
  });

  it('is null for what is not a moment', () => {
    expect(['', 'soon', '1:2:3', '-4'].map(parseTime)).toEqual([null, null, null, null]);
  });
});

describe('partName', () => {
  it('numbers a part after the original, with the extension it came back with', () => {
    expect(partName('Video/Final clip.mov', 1, 'm4a')).toBe('Final clip — 2.m4a');
  });
});
