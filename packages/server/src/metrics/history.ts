import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { dataDir } from '../storage/paths.ts';

/** How long history is kept (D-165): three months of minutes, every game ever played. */
const SAMPLES_KEPT_MS = 90 * 24 * 60 * 60 * 1000;

/** One minute of the server, as the dashboard charts it. */
export interface Sample {
  at: number;
  connections: number;
  rooms: number;
  occupied: number;
  playing: number;
  serverMb: number;
  freeMb: number;
  /** Of one core, over the minute. */
  cpuPercent: number;
  /** What the server kept messages waiting, over the minute. */
  waitP99Ms: number;
  waitMaxMs: number;
  /** Sent out by the machine over the minute; null where it can't be read. */
  bytesOut: number | null;
}

/** A game as the history keeps it, past its room's deletion. */
export interface GameRow {
  roomId: string;
  pin: string;
  name: string;
  packName: string;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  roundsTotal: number;
  roundReached: number | null;
  peakScreens: number;
  updates: number;
  updateBytes: number;
  mediaBytes: number;
  lastSeenAt: number;
  /** Set when the room is deleted: by its day running out, the host, or the owner. */
  goneAt: number | null;
  goneHow: string | null;
}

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
`;

/** The history file in the data folder, opened once per data folder — tests point it
 *  somewhere else, and get their own. */
function db(): DatabaseSync {
  const folder = join(dataDir(), 'metrics');
  const file = join(folder, 'history.sqlite');
  if (database && openedAt === file) return database;

  database?.close();
  mkdirSync(folder, { recursive: true });
  database = new DatabaseSync(file);
  database.exec(SCHEMA);
  openedAt = file;
  return database;
}

export function recordSample(sample: Sample): void {
  db()
    .prepare('insert or replace into samples values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(
      sample.at,
      sample.connections,
      sample.rooms,
      sample.occupied,
      sample.playing,
      sample.serverMb,
      sample.freeMb,
      sample.cpuPercent,
      sample.waitP99Ms,
      sample.waitMaxMs,
      sample.bytesOut,
    );
}

/** The samples from `from` on, gathered into buckets of `bucketMs`: the busiest moment of
 *  each for the counts and the waits, the traffic summed. */
export function samplesSince(from: number, bucketMs: number): Sample[] {
  const rows = db()
    .prepare(
      // Numbers arrive as reals: cast, or the division keeps its fraction.
      `select (at / cast(? as integer)) * cast(? as integer) as bucket, max(connections) as connections, max(rooms) as rooms,
         max(occupied) as occupied, max(playing) as playing, max(server_mb) as serverMb,
         min(free_mb) as freeMb, max(cpu_percent) as cpuPercent,
         max(wait_p99_ms) as waitP99Ms, max(wait_max_ms) as waitMaxMs,
         sum(bytes_out) as bytesOut
       from samples where at >= ? group by bucket order by bucket`,
    )
    .all(bucketMs, bucketMs, from);
  return rows.map(({ bucket, ...rest }) => ({ at: bucket, ...rest })) as unknown as Sample[];
}

/** What a game is now, written over what the history had — its counters are added to. */
export function noteGame(
  game: Omit<GameRow, 'updates' | 'updateBytes' | 'mediaBytes' | 'goneAt' | 'goneHow'>,
  added: { updates: number; updateBytes: number; mediaBytes: number },
): void {
  db()
    .prepare(
      `insert into games (room_id, pin, name, pack_name, created_at, started_at, ended_at,
         rounds_total, round_reached, peak_screens, updates, update_bytes, media_bytes,
         last_seen_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       on conflict (room_id) do update set
         name = excluded.name, started_at = excluded.started_at, ended_at = excluded.ended_at,
         round_reached = excluded.round_reached,
         peak_screens = max(peak_screens, excluded.peak_screens),
         updates = updates + excluded.updates, update_bytes = update_bytes + excluded.update_bytes,
         media_bytes = media_bytes + excluded.media_bytes, last_seen_at = excluded.last_seen_at`,
    )
    .run(
      game.roomId,
      game.pin,
      game.name,
      game.packName,
      game.createdAt,
      game.startedAt,
      game.endedAt,
      game.roundsTotal,
      game.roundReached,
      game.peakScreens,
      added.updates,
      added.updateBytes,
      added.mediaBytes,
      game.lastSeenAt,
    );
}

export function noteGameGone(roomId: string, how: string, at = Date.now()): void {
  db()
    .prepare('update games set gone_at = ?, gone_how = ? where room_id = ? and gone_at is null')
    .run(at, how, roomId);
}

const GAME_COLUMNS = `room_id as roomId, pin, name, pack_name as packName,
  created_at as createdAt, started_at as startedAt, ended_at as endedAt,
  rounds_total as roundsTotal, round_reached as roundReached, peak_screens as peakScreens,
  updates, update_bytes as updateBytes, media_bytes as mediaBytes, last_seen_at as lastSeenAt,
  gone_at as goneAt, gone_how as goneHow`;

/** The games played, newest first. */
export function recentGames(limit: number): GameRow[] {
  return db()
    .prepare(`select ${GAME_COLUMNS} from games order by created_at desc limit ?`)
    .all(limit) as unknown as GameRow[];
}

export function gameRow(roomId: string): GameRow | null {
  const row = db().prepare(`select ${GAME_COLUMNS} from games where room_id = ?`).get(roomId);
  return (row as unknown as GameRow | undefined) ?? null;
}

/** Drops minutes older than the history keeps. */
export function pruneHistory(now = Date.now()): void {
  db()
    .prepare('delete from samples where at < ?')
    .run(now - SAMPLES_KEPT_MS);
}

/** Only for tests and shutdown: close the file. */
export function closeHistory(): void {
  database?.close();
  database = null;
  openedAt = null;
}
