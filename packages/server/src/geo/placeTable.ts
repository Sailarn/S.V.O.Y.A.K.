import { DatabaseSync } from 'node:sqlite';

/** The table of places (D-170): each place once, and the address ranges pointing at it —
 *  IPv4 keyed by number, IPv6 by its 16 bytes. Read from disk on every lookup, so the server
 *  keeps none of it in memory. */
export const PLACE_SCHEMA = `
  create table places (id integer primary key, country text, region text, city text);
  create table v4 (start integer primary key, finish integer, place integer);
  create table v6 (start blob primary key, finish blob, place integer) without rowid;
`;

export function openPlaces(file: string, readOnly: boolean): DatabaseSync {
  return new DatabaseSync(file, { readOnly });
}

export function hexBytes(hex: string): Uint8Array {
  return Buffer.from(hex, 'hex');
}
