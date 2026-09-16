import { readFile } from 'node:fs/promises';
import type { PackSummary } from '@svoyak/siq';
import { packSummaryPath } from '../storage/paths.ts';
import type { ImportedPack } from './import.ts';

/** What was written down when the pack was imported. Reading the little JSON beside the
 *  archive is cheaper than opening the archive again. */
export async function packRecord(packId: string): Promise<ImportedPack | null> {
  try {
    return JSON.parse(await readFile(packSummaryPath(packId), 'utf8')) as ImportedPack;
  } catch {
    return null;
  }
}

export async function packSummary(packId: string): Promise<PackSummary | null> {
  return (await packRecord(packId))?.summary ?? null;
}
