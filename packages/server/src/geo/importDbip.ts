// Builds the place table (D-170) from DB-IP's free "IP to City Lite" CSV:
//   tsx src/geo/importDbip.ts <dbip-city-lite.csv.gz> <places.sqlite>
// Written beside the target and moved over it, so the server never reads half a table.
// IP geolocation by DB-IP (https://db-ip.com), CC BY 4.0.
import { createReadStream, renameSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { addressKey } from './address.ts';
import { csvFields } from './csvLine.ts';
import { hexBytes, openPlaces, PLACE_SCHEMA } from './placeTable.ts';

const [source = '', target = ''] = process.argv.slice(2);
const UNKNOWN_COUNTRY = 'ZZ';
const BATCH = 50_000;

interface Range {
  family: 4 | 6;
  start: number | string;
  finish: number | string;
  place: number;
}

/** Whether `next` starts right where `range` ends, on the same place: one range, then. */
function continues(range: Range, next: Range): boolean {
  if (range.family !== next.family || range.place !== next.place) return false;
  if (range.family === 4) return Number(range.finish) + 1 === Number(next.start);
  return BigInt(`0x${range.finish}`) + 1n === BigInt(`0x${next.start}`);
}

async function main(): Promise<void> {
  if (!source || !target) throw new Error('usage: importDbip.ts <csv.gz> <places.sqlite>');
  const building = `${target}.building`;
  rmSync(building, { force: true });
  const db = openPlaces(building, false);
  db.exec('pragma journal_mode = off; pragma synchronous = off;');
  db.exec(PLACE_SCHEMA);
  const insertPlace = db.prepare('insert into places values (?, ?, ?, ?)');
  const insertV4 = db.prepare('insert into v4 values (?, ?, ?)');
  const insertV6 = db.prepare('insert into v6 values (?, ?, ?)');
  const places = new Map<string, number>();
  let pending: Range | null = null;
  let written = 0;

  const write = (range: Range) => {
    if (range.family === 4) insertV4.run(range.start, range.finish, range.place);
    else insertV6.run(hexBytes(String(range.start)), hexBytes(String(range.finish)), range.place);
    written += 1;
    if (written % BATCH === 0) db.exec('commit; begin');
  };

  db.exec('begin');
  const lines = createInterface({ input: createReadStream(source).pipe(createGunzip()) });
  for await (const line of lines) {
    const [first = '', last = '', , country = '', region = '', city = ''] = csvFields(line);
    if (country === UNKNOWN_COUNTRY) continue;
    const start = addressKey(first);
    const finish = addressKey(last);
    if (!start || !finish || start.family !== finish.family) continue;
    const name = `${country}\u0000${region}\u0000${city}`;
    let place = places.get(name);
    if (place === undefined) {
      place = places.size + 1;
      places.set(name, place);
      insertPlace.run(place, country, region, city);
    }
    const range: Range = { family: start.family, start: start.key, finish: finish.key, place };
    if (pending && continues(pending, range)) pending.finish = range.finish;
    else {
      if (pending) write(pending);
      pending = range;
    }
  }
  if (pending) write(pending);
  db.exec('commit');
  db.exec('vacuum');
  db.close();
  renameSync(building, target);
  process.stdout.write(`[geo] ${places.size} places, ${written} ranges → ${target}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`[geo] ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
