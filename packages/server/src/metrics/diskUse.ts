import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Tally } from '@svoyak/protocol';
import { dataDir } from '../storage/paths.ts';

/** How much of the disk each part of the data folder takes (D-169): packs, rooms, sounds,
 *  the history, the place table. Measured in the background every few minutes, never on
 *  the request that asks. */

const MEASURE_EVERY_MS = 10 * 60 * 1000;

let measured: { at: number; parts: Tally[] } | null = null;
let measuring = false;

async function sizeOf(path: string): Promise<number> {
  const info = await stat(path);
  if (!info.isDirectory()) return info.size;
  let total = 0;
  for (const entry of await readdir(path)) total += await sizeOf(join(path, entry));
  return total;
}

async function measure(now: number): Promise<void> {
  measuring = true;
  try {
    const folder = dataDir();
    const parts: Tally[] = [];
    for (const name of await readdir(folder)) {
      parts.push({ name, count: await sizeOf(join(folder, name)).catch(() => 0) });
    }
    measured = { at: now, parts: parts.sort((left, right) => right.count - left.count) };
  } catch {
    // No data folder yet: nothing to measure.
  } finally {
    measuring = false;
  }
}

/** The data folder's parts by bytes, largest first, as last measured; null until the first
 *  measuring is done. Asking starts the next one once the last is old. */
export function dataUse(now = Date.now()): Tally[] | null {
  if (!measuring && (measured === null || now - measured.at >= MEASURE_EVERY_MS)) {
    void measure(now);
  }
  return measured?.parts ?? null;
}
