import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { dataDir } from '../storage/paths.ts';

/** How long history is kept (D-165): three months of minutes and of devices, every game
 *  ever played. */
const KEPT_MS = 90 * 24 * 60 * 60 * 1000;

let database: DatabaseSync | null = null;
let openedAt: string | null = null;

const SCHEMA = `
  pragma journal_mode = wal;
  create table if not exists samples (
    at integer primary key, connections integer, rooms integer, occupied integer,
    playing integer, server_mb integer, free_mb integer, cpu_percent integer,
    wait_p99_ms integer, wait_max_ms integer, bytes_out integer
  );
  create table if not exists games (
    room_id text primary key, pin text, name text, pack_name text, created_at integer,
    started_at integer, ended_at integer, rounds_total integer, round_reached integer,
    peak_screens integer default 0, updates integer default 0, update_bytes integer default 0,
    media_bytes integer default 0, last_seen_at integer, gone_at integer, gone_how text
  );
  create table if not exists places (
    hour integer, country text, region text, city text, connections integer default 0,
    primary key (hour, country, region, city)
  );
  create table if not exists game_places (
    room_id text, country text, region text, city text,
    primary key (room_id, country, region, city)
  );
  create table if not exists devices (
    hour integer, system text, browser text, connections integer default 0,
    primary key (hour, system, browser)
  );
`;

/** Columns added since the tables were first made: a history file from before gets them,
 *  empty for the time before. */
const ADDED_COLUMNS: ReadonlyArray<readonly [table: string, column: string]> = [
  ['samples', 'hosts integer'],
  ['samples', 'players integer'],
  ['samples', 'watchers integer'],
  ['samples', 'bytes_in integer'],
  ['games', 'peak_players integer default 0'],
  ['games', 'peak_watchers integer default 0'],
  ['games', 'paused_host_ms integer default 0'],
  ['games', 'paused_auto_ms integer default 0'],
];

function addMissingColumns(opened: DatabaseSync): void {
  for (const [table, column] of ADDED_COLUMNS) {
    const name = column.split(' ')[0];
    const columns = opened.prepare(`pragma table_info(${table})`).all();
    if (!columns.some((each) => each.name === name)) {
      opened.exec(`alter table ${table} add column ${column}`);
    }
  }
}

/** The history file in the data folder, opened once per data folder — tests point it
 *  somewhere else, and get their own. */
export function historyDb(): DatabaseSync {
  const folder = join(dataDir(), 'metrics');
  const file = join(folder, 'history.sqlite');
  if (database && openedAt === file) return database;

  database?.close();
  mkdirSync(folder, { recursive: true });
  database = new DatabaseSync(file);
  database.exec(SCHEMA);
  addMissingColumns(database);
  openedAt = file;
  return database;
}

/** Drops minutes and devices older than the history keeps. */
export function pruneHistory(now = Date.now()): void {
  const db = historyDb();
  db.prepare('delete from samples where at < ?').run(now - KEPT_MS);
  db.prepare('delete from devices where hour < ?').run(now - KEPT_MS);
  db.prepare('delete from places where hour < ?').run(now - KEPT_MS);
}

/** Only for tests and shutdown: close the file. */
export function closeHistory(): void {
  database?.close();
  database = null;
  openedAt = null;
}
