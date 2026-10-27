import { describe, expect, it } from 'vitest';
import { countryName, placeLabel } from '@/place';

describe('place names', () => {
  it('spells a country out, and a place by its city', () => {
    expect(countryName('UA')).toBe('Ukraine');
    expect(placeLabel({ country: 'UA', region: 'Kyiv City', city: 'Kyiv' })).toBe('Kyiv, Ukraine');
    expect(placeLabel({ country: 'SE', region: '', city: '' })).toBe('Sweden');
    expect(placeLabel(null)).toBe('unknown');
  });
});
