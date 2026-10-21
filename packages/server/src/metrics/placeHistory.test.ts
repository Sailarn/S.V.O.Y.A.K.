import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeHistory } from './history.ts';
import { cityLabel, gamePlaces, noteGamePlaces, notePlace, placesSince } from './placeHistory.ts';

const KYIV = { country: 'UA', region: 'Kyiv City', city: 'Kyiv' };
const LVIV = { country: 'UA', region: 'Lviv', city: 'Lviv' };
const NOW = Date.UTC(2026, 9, 21, 20, 0, 0);

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-places-'));
});

afterEach(() => closeHistory());

describe('place history', () => {
  it('tallies connections by country and by city', () => {
    notePlace(KYIV, NOW);
    notePlace(KYIV, NOW);
    notePlace(LVIV, NOW);

    expect(placesSince(NOW)).toEqual({
      countries: [{ name: 'UA', count: 3 }],
      cities: [
        { name: 'Kyiv, UA', count: 2 },
        { name: 'Lviv, UA', count: 1 },
      ],
    });
  });

  it("keeps every place a game's screens came from, once each", () => {
    noteGamePlaces('room-a', [KYIV, LVIV]);
    noteGamePlaces('room-a', [KYIV]);

    expect(gamePlaces('room-a')).toHaveLength(2);
  });

  it('names a place by its city, else its region, else its country', () => {
    expect(cityLabel({ country: 'SE', region: 'Stockholm', city: '' })).toBe('Stockholm, SE');
    expect(cityLabel({ country: 'SE', region: '', city: '' })).toBe('SE');
  });
});
