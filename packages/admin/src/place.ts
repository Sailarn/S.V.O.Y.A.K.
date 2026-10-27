import type { Place, Tally } from '@svoyak/protocol';

const regions = new Intl.DisplayNames(['en'], { type: 'region' });

/** "Ukraine" for "UA"; the code itself for anything the browser can't name. */
export function countryName(code: string): string {
  try {
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}

/** "Kyiv, Ukraine"; the region when the city is not known. */
export function placeLabel(place: Place | null): string {
  if (!place) return 'unknown';
  const local = place.city || place.region;
  const country = countryName(place.country);
  return local ? `${local}, ${country}` : country;
}

/** Country tallies with their names spelled out. */
export function namedCountries(tallies: Tally[]): Tally[] {
  return tallies.map((tally) => ({ ...tally, name: countryName(tally.name) }));
}
