import { describe, expect, it } from 'vitest';
import { entryAt, nextEntryAt } from '@/screens/game/showReveal.ts';

// Three entries over six seconds: two seconds each.
const pace = { startedAt: 10_000, until: 16_000, total: 3 };

describe('entryAt', () => {
  it('shows the first entry the moment the card comes up', () => {
    expect(entryAt(pace, 10_000)).toBe(0);
  });

  it('moves on one entry every share of the time', () => {
    expect(entryAt(pace, 12_000)).toBe(1);
    expect(entryAt(pace, 13_999)).toBe(1);
  });

  it('stays on the last once the time is out', () => {
    expect(entryAt(pace, 30_000)).toBe(2);
  });

  it('goes to the last at once on a card with no time to share', () => {
    expect(entryAt({ ...pace, until: 10_000 }, 10_000)).toBe(2);
  });
});

describe('nextEntryAt', () => {
  it('names when the next entry comes up', () => {
    expect(nextEntryAt(pace, 12_500)).toBe(14_000);
  });

  it('is null while the last is up', () => {
    expect(nextEntryAt(pace, 14_000)).toBeNull();
  });
});
