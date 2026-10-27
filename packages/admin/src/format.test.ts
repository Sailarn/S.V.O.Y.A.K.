import { describe, expect, it } from 'vitest';
import { ago, bytes, level, span } from './format.ts';

describe('format', () => {
  it('writes sizes the way a person reads them', () => {
    expect([bytes(512 * 1024), bytes(3.4 * 1024 ** 2), bytes(11.57 * 1024 ** 3)]).toEqual([
      '512 KB',
      '3.4 MB',
      '11.57 GB',
    ]);
  });

  it('says how long ago, coarsely', () => {
    const now = Date.UTC(2026, 9, 21, 12);

    expect([
      ago(now - 5_000, now),
      ago(now - 4 * 60_000, now),
      ago(now - 3 * 3_600_000, now),
    ]).toEqual(['just now', '4 min ago', '3 h ago']);
  });

  it('writes a duration in its largest whole units', () => {
    expect([span(45_000), span(12 * 60_000), span(80 * 60_000)]).toEqual([
      '45 s',
      '12 min',
      '1 h 20 min',
    ]);
  });

  it('turns warning at half and alarming at four fifths', () => {
    expect([level(0.2), level(0.5), level(0.85)]).toEqual(['good', 'warn', 'onair']);
  });
});
