import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { packPath, packSummaryPath, packsDir } from '../storage/paths.ts';
import { packTtlMs } from '../storage/retention.ts';
import type { ImportedPack } from './import.ts';
import { forgetParsed } from './serve.ts';

export interface StoredPack extends ImportedPack {
  storedAt: number;
  /** When a game last pointed at this pack. The clock the expiry runs on. */
  lastUsedAt: number;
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
  const packs = storedPacks();

  const sameFile = packs.find((pack) => pack.sourceId === sourceId);
  if (sameFile) return { how: 'file', pack: sameFile };

  if (fingerprint === undefined) return null;
  const sameQuestions = packs.find((pack) => pack.fingerprint === fingerprint);
  return sameQuestions ? { how: 'questions', pack: sameQuestions } : null;
}

/** A game just pointed at this pack, so its day starts again. */
export function markUsed(packId: string, now = Date.now()): void {
  const record = storedPack(packId);
  if (!record) return;

  record.lastUsedAt = now;
  write(record);
}

/** Deletes every pack no room points at and nobody has used for a day (D-162) — archive
 *  and record both, so the server keeps nothing of it. Says which went. */
export function expirePacks(inUse: Set<string>, now = Date.now()): string[] {
  const ttl = packTtlMs();
  const expired = storedPacks().filter(
    (record) => !inUse.has(record.packId) && now - record.lastUsedAt >= ttl,
  );

  for (const { packId } of expired) {
    try {
      rmSync(packPath(packId), { force: true });
      rmSync(packSummaryPath(packId), { force: true });
      forgetParsed(packId);
    } catch {
      // The record goes last, so a pack whose archive would not go is found again next sweep.
    }
  }

  return expired.map(({ packId }) => packId);
}

/** A pack that can still be played: its archive is where it should be. */
export function isPlayable(packId: string): boolean {
  return existsSync(packPath(packId));
}
