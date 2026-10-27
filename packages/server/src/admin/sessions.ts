import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { dataDir } from '../storage/paths.ts';

/** How long a signed-in device stays signed in (D-165). */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN_BYTES = 32;

let database: DatabaseSync | null = null;
let openedAt: string | null = null;

/** The owner's sessions, in a file of their own — a deploy or a restart signs nobody out. Only
 *  each token's digest is kept, so the file alone signs nobody in. */
function db(): DatabaseSync {
  const folder = join(dataDir(), 'admin');
  const file = join(folder, 'sessions.sqlite');
  if (database && openedAt === file) return database;

  database?.close();
  mkdirSync(folder, { recursive: true });
  database = new DatabaseSync(file);
  database.exec(
    'create table if not exists sessions (digest text primary key, expires_at integer)',
  );
  openedAt = file;
  return database;
}

function digestOf(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** A new session; its token goes to the browser and nowhere else. */
export function openSession(now = Date.now()): string {
  const token = randomBytes(TOKEN_BYTES).toString('hex');
  const store = db();
  store.prepare('delete from sessions where expires_at <= ?').run(now);
  store.prepare('insert into sessions values (?, ?)').run(digestOf(token), now + SESSION_TTL_MS);
  return token;
}

export function isSession(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const row = db()
    .prepare('select expires_at as expiresAt from sessions where digest = ?')
    .get(digestOf(token)) as { expiresAt: number } | undefined;
  return row !== undefined && row.expiresAt > now;
}

export function closeSession(token: string | undefined): void {
  if (token) db().prepare('delete from sessions where digest = ?').run(digestOf(token));
}

/** Only for tests: close the file. */
export function closeSessions(): void {
  database?.close();
  database = null;
  openedAt = null;
}
