import { homedir } from 'node:os';
import { join } from 'node:path';

/** Every byte the server owns lives under one directory (D-42): the Mac in development,
 *  a real server later, same layout in both. */
export function dataDir(): string {
  return process.env.SVOYAK_DATA_DIR ?? join(homedir(), '.svoyak');
}

export function packsDir(): string {
  return join(dataDir(), 'packs');
}

/** The host's own sounds (D-90), each stored once by its content's hash. */
export function soundsDir(): string {
  return join(dataDir(), 'sounds');
}

export function uploadsDir(): string {
  return join(dataDir(), 'uploads');
}

/** Packs are content-addressed, so the same file uploaded twice is stored once. */
export function packPath(packId: string): string {
  return join(packsDir(), `${packId}.siq`);
}

export function packSummaryPath(packId: string): string {
  return join(packsDir(), `${packId}.json`);
}
