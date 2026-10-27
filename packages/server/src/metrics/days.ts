import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DayCounts } from '@svoyak/protocol';
import { dataDir } from '../storage/paths.ts';
import { machineSentBytes } from './network.ts';

/** How many days of counts the server keeps (D-164): two months, for "this month" and the
 *  one before it. */
const DAYS_KEPT = 62;

export type CountedField = 'roomsOpened' | 'packsUploaded' | 'refused';
export type PeakField = 'peakConnections' | 'peakRooms';

interface Saved {
  days: Record<string, DayCounts>;
  /** The network card's own count when it was last read, to add only what is new. */
  lastSentBytes: number | null;
}

const EMPTY_DAY: DayCounts = {
  roomsOpened: 0,
  packsUploaded: 0,
  refused: 0,
  peakConnections: 0,
  peakRooms: 0,
  bytesOut: 0,
};

let saved: Saved | null = null;
let loadedFrom: string | null = null;

function fileOf(): string {
  return join(dataDir(), 'metrics', 'days.json');
}

function state(): Saved {
  const file = fileOf();
  if (saved && loadedFrom === file) return saved;

  loadedFrom = file;
  try {
    saved = JSON.parse(readFileSync(file, 'utf8')) as Saved;
  } catch {
    saved = { days: {}, lastSentBytes: null };
  }
  return saved;
}

/** Written beside the file and moved over it, so a crash never leaves half of one. Counting
 *  never throws into the game: a write that fails is tried again with the next count. */
function save(): void {
  try {
    const file = fileOf();
    mkdirSync(join(dataDir(), 'metrics'), { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(state()));
    renameSync(`${file}.tmp`, file);
  } catch {
    // Kept in memory; the next save carries it.
  }
}

export function dayKey(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

function today(now: number): DayCounts {
  const { days } = state();
  const key = dayKey(now);
  days[key] ??= { ...EMPTY_DAY };
  for (const old of Object.keys(days).sort().slice(0, -DAYS_KEPT)) delete days[old];
  return days[key];
}

export function count(field: CountedField, now = Date.now()): void {
  today(now)[field] += 1;
  save();
}

/** Raises today's peak when `value` is above it. */
export function notePeak(field: PeakField, value: number, now = Date.now()): void {
  const day = today(now);
  if (value <= day[field]) return;
  day[field] = value;
  save();
}

/** Adds what the network card sent since its last reading to today. A count lower than last
 *  time means the machine restarted and the card began again from zero. */
export function noteSentBytes(total: number, now = Date.now()): void {
  const current = state();
  const last = current.lastSentBytes;
  const sent = last === null ? 0 : total >= last ? total - last : total;
  today(now).bytesOut += sent;
  current.lastSentBytes = total;
  save();
}

/** Takes the network card's count first, so the month's traffic is up to the minute. */
export function monthBytesSent(now = Date.now()): number | null {
  const sent = machineSentBytes();
  if (sent === null) return null;
  noteSentBytes(sent, now);
  const month = new Date(now).toISOString().slice(0, 7);
  return recentDays()
    .filter(({ day }) => day.startsWith(month))
    .reduce((sum, { counts }) => sum + counts.bytesOut, 0);
}

/** The days kept, newest first. */
export function recentDays(): Array<{ day: string; counts: DayCounts }> {
  return Object.entries(state().days)
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([day, counts]) => ({ day, counts }));
}

/** Only for tests: forget what is held in memory. */
export function resetDays(): void {
  saved = null;
  loadedFrom = null;
}
