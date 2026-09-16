import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { packPath, packSummaryPath, packsDir } from '../storage/paths.ts';
import type { ImportedPack } from './import.ts';

/** A pack lives while a game points at it; its media goes fourteen days after the last
 *  game that used it (D-48). The questions stay: what expires is the heavy part. */
export const MEDIA_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export interface StoredPack extends ImportedPack {
  storedAt: number;
  /** When a game last pointed at this pack. The clock the expiry runs on. */
  lastUsedAt: number;
  /** Set once the archive has been taken away; the summary outlives it. */
  mediaExpiredAt?: number;
}

function read(file: string): StoredPack | null {
  try {
    const record = JSON.parse(readFileSync(file, 'utf8')) as StoredPack;
    return typeof record.packId === 'string' ? record : null;
  } catch {
    return null;
  }
}

function write(record: StoredPack): void {
  writeFileSync(packSummaryPath(record.packId), JSON.stringify(record, null, 2));
}

/** Every pack the server has ever stored, newest first. A handful of small JSON files —
 *  cheap enough to read whenever somebody uploads. */
export function storedPacks(): StoredPack[] {
  let names: string[];
  try {
    names = readdirSync(packsDir());
  } catch {
    return [];
  }

  return names
    .filter((name) => name.endsWith('.json'))
    .map((name) => read(join(packsDir(), name)))
    .filter((record): record is StoredPack => record !== null)
    .sort((left, right) => right.storedAt - left.storedAt);
}

export function storedPack(packId: string): StoredPack | null {
  return read(packSummaryPath(packId));
}

export interface Match {
  /** `file` is the same bytes as last time; `questions` is the same pack re-exported —
   *  a different file with the same rounds, themes, prices and answers (D-47). */
  how: 'file' | 'questions';
  pack: StoredPack;
}

/** What the server already has that looks like this upload. The file is asked about
 *  first, because identical bytes need no further thought. */
export function matchUpload(sourceId: string, fingerprint?: string): Match | null {
  const packs = storedPacks().filter((pack) => pack.mediaExpiredAt === undefined);

  const sameFile = packs.find((pack) => pack.sourceId === sourceId);
  if (sameFile) return { how: 'file', pack: sameFile };

  if (fingerprint === undefined) return null;
  const sameQuestions = packs.find((pack) => pack.fingerprint === fingerprint);
  return sameQuestions ? { how: 'questions', pack: sameQuestions } : null;
}

/** A game just pointed at this pack, so its fourteen days start again. */
export function markUsed(packId: string, now = Date.now()): void {
  const record = storedPack(packId);
  if (!record) return;

  record.lastUsedAt = now;
  write(record);
}

/** Takes the archive away from packs no game points at and nobody has used in a
 *  fortnight. The record stays, so the pack is still recognised when it comes back. */
export function expireMedia(inUse: Set<string>, now = Date.now()): string[] {
  const expired: string[] = [];

  for (const record of storedPacks()) {
    if (record.mediaExpiredAt !== undefined) continue;
    if (inUse.has(record.packId)) continue;
    if (now - record.lastUsedAt < MEDIA_TTL_MS) continue;

    try {
      rmSync(packPath(record.packId), { force: true });
    } catch {
      // Whether the file went or not, the record is marked: a second sweep tries again.
    }
    write({ ...record, mediaExpiredAt: now });
    expired.push(record.packId);
  }

  return expired;
}

/** A pack that can still be played: its archive is where it should be. */
export function isPlayable(packId: string): boolean {
  return existsSync(packPath(packId));
}
