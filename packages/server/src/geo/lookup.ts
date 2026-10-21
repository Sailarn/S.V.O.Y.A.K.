import { statSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Place } from '@svoyak/protocol';
import { dataDir } from '../storage/paths.ts';
import { addressKey } from './address.ts';
import { hexBytes, openPlaces } from './placeTable.ts';

/** Where an address is (D-170), read from the place table on disk: a few pages a lookup,
 *  nothing held in memory but the last addresses asked about. No table — a server set up
 *  without it — and every place is unknown. */

const RECHECK_MS = 60 * 60 * 1000;
const REMEMBERED = 2_000;

let table: DatabaseSync | null = null;
let openedFile: string | null = null;
let openedVersion = 0;
let checkedAt = 0;
const remembered = new Map<string, Place | null>();

export function placesFile(): string {
  return join(dataDir(), 'geo', 'places.sqlite');
}

/** The table, opened again when the monthly update has put a new one in its place. */
function current(now: number): DatabaseSync | null {
  const file = placesFile();
  if (table && openedFile === file && now - checkedAt < RECHECK_MS) return table;
  checkedAt = now;
  let version: number;
  try {
    version = statSync(file).mtimeMs;
  } catch {
    table?.close();
    table = null;
    return null;
  }
  if (table && openedFile === file && version === openedVersion) return table;
  table?.close();
  table = openPlaces(file, true);
  openedFile = file;
  openedVersion = version;
  remembered.clear();
  return table;
}

function find(db: DatabaseSync, address: string): Place | null {
  const key = addressKey(address);
  if (!key) return null;
  const range =
    key.family === 4
      ? db
          .prepare('select finish, place from v4 where start <= ? order by start desc limit 1')
          .get(key.key)
      : db
          .prepare('select finish, place from v6 where start <= ? order by start desc limit 1')
          .get(hexBytes(key.key));
  if (!range) return null;
  const finish = range.finish;
  const inside =
    key.family === 4
      ? Number(finish) >= key.key
      : Buffer.compare(Buffer.from(finish as Uint8Array), Buffer.from(hexBytes(key.key))) >= 0;
  if (!inside) return null;
  const place = db
    .prepare('select country, region, city from places where id = ?')
    .get(range.place as number);
  return (place as unknown as Place | undefined) ?? null;
}

export function placeOf(address: string, now = Date.now()): Place | null {
  if (remembered.has(address)) return remembered.get(address) ?? null;
  let place: Place | null = null;
  try {
    const db = current(now);
    place = db ? find(db, address) : null;
  } catch {
    place = null;
  }
  remembered.set(address, place);
  if (remembered.size > REMEMBERED) {
    const oldest = remembered.keys().next().value;
    if (oldest !== undefined) remembered.delete(oldest);
  }
  return place;
}

/** Only for tests: forget the open table and what was asked. */
export function resetPlaces(): void {
  table?.close();
  table = null;
  openedFile = null;
  remembered.clear();
}
