import type { Place, Places } from '@svoyak/protocol';
import { historyDb } from './history.ts';
import { add, tallied } from './tally.ts';

/** Where connections came from (D-170), hour by hour, and every place each game's screens
 *  came from. Places only — never an address. */

const HOUR_MS = 60 * 60 * 1000;
/** How many cities a summary names. */
const CITIES_LISTED = 15;

function hourOf(at: number): number {
  return Math.floor(at / HOUR_MS) * HOUR_MS;
}

/** "Kyiv, UA"; the region when the city is not known, the country alone when neither is. */
export function cityLabel(place: Place): string {
  const local = place.city || place.region;
  return local ? `${local}, ${place.country}` : place.country;
}

/** One more connection from `place` this hour. Never throws into the game. */
export function notePlace(place: Place, now = Date.now()): void {
  try {
    historyDb()
      .prepare(
        `insert into places (hour, country, region, city, connections) values (?, ?, ?, ?, 1)
         on conflict (hour, country, region, city) do update set connections = connections + 1`,
      )
      .run(hourOf(now), place.country, place.region, place.city);
  } catch {
    // History is for reading later.
  }
}

/** Places tallied by country and by city. */
export function placesTally(places: Array<Place & { count: number }>): Places {
  const countries = new Map<string, number>();
  const cities = new Map<string, number>();
  for (const place of places) {
    add(countries, place.country, place.count);
    add(cities, cityLabel(place), place.count);
  }
  return { countries: tallied(countries), cities: tallied(cities).slice(0, CITIES_LISTED) };
}

/** Connections made from `from` on, by place. */
export function placesSince(from: number): Places {
  const rows = historyDb()
    .prepare(
      `select country, region, city, sum(connections) as count from places where hour >= ?
       group by country, region, city`,
    )
    .all(hourOf(from));
  return placesTally(rows as unknown as Array<Place & { count: number }>);
}

/** Adds the places a game's screens are in now to those it has had. */
export function noteGamePlaces(roomId: string, places: Place[]): void {
  const insert = historyDb().prepare(
    'insert or ignore into game_places (room_id, country, region, city) values (?, ?, ?, ?)',
  );
  for (const place of places) insert.run(roomId, place.country, place.region, place.city);
}

export function gamePlaces(roomId: string): Place[] {
  return historyDb()
    .prepare('select country, region, city from game_places where room_id = ? order by country')
    .all(roomId) as unknown as Place[];
}
