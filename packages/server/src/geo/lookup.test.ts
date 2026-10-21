import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { addressKey } from './address.ts';
import { placeOf, placesFile, resetPlaces } from './lookup.ts';
import { hexBytes, openPlaces, PLACE_SCHEMA } from './placeTable.ts';

function v4(address: string): number {
  const key = addressKey(address);
  return key?.family === 4 ? key.key : -1;
}

function v6(address: string): Uint8Array {
  const key = addressKey(address);
  return hexBytes(key?.family === 6 ? key.key : '');
}

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-geo-'));
  resetPlaces();
});

function buildTable(): void {
  mkdirSync(dirname(placesFile()), { recursive: true });
  const db = openPlaces(placesFile(), false);
  db.exec(PLACE_SCHEMA);
  db.prepare('insert into places values (1, ?, ?, ?)').run('UA', 'Kyiv City', 'Kyiv');
  db.prepare('insert into places values (2, ?, ?, ?)').run('SE', 'Stockholm', 'Stockholm');
  db.prepare('insert into v4 values (?, ?, 1)').run(v4('5.58.0.0'), v4('5.58.255.255'));
  db.prepare('insert into v6 values (?, ?, 2)').run(v6('2a02:aa0::'), v6('2a02:aa0:ffff::'));
  db.close();
}

describe('placeOf', () => {
  it('finds the place of an address inside a range, IPv4 or IPv6', () => {
    buildTable();

    expect(placeOf('5.58.12.34')).toEqual({ country: 'UA', region: 'Kyiv City', city: 'Kyiv' });
    expect(placeOf('::ffff:5.58.12.34')?.country).toBe('UA');
    expect(placeOf('2a02:aa0:1::5')?.city).toBe('Stockholm');
  });

  it('knows nothing of an address between ranges, or without a table', () => {
    expect(placeOf('5.58.12.34')).toBeNull();

    resetPlaces();
    buildTable();

    expect(placeOf('5.59.0.1')).toBeNull();
  });
});
