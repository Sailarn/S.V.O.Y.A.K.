import { createHmac, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dataDir } from '../storage/paths.ts';

const SECRET_BYTES = 32;
const KEY_LENGTH = 32;

/** The server's own secret the pack keys are made with: made once, kept in the data
 *  directory so the keys outlive a restart. */
let secret: { dir: string; bytes: Buffer } | null = null;

function secretBytes(): Buffer {
  const dir = dataDir();
  if (secret?.dir === dir) return secret.bytes;
  const path = join(dir, 'pack-key.secret');
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch {
    bytes = randomBytes(SECRET_BYTES);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes, { mode: 0o600 });
  }
  secret = { dir, bytes };
  return bytes;
}

/** The key that opens a pack's questions and answers, given only to the browser that
 *  uploaded it: the same pack always has the same key, and nobody can work it out from the
 *  pack's id. */
export function packKeyOf(packId: string): string {
  return createHmac('sha256', secretBytes()).update(packId).digest('hex').slice(0, KEY_LENGTH);
}

/** Whether a request's key opens this pack. */
export function opensPack(packId: string, key: string | string[] | undefined): boolean {
  return typeof key === 'string' && key === packKeyOf(packId);
}
