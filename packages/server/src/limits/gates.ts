import { statfsSync } from 'node:fs';
import { takesNoNewcomers } from '../control/service.ts';
import { count } from '../metrics/days.ts';
import { dataDir } from '../storage/paths.ts';
import { RateLimit } from './rateLimit.ts';
import { limitOf } from './settings.ts';

const HOUR_MS = 60 * 60 * 1000;
const BYTES_PER_MB = 1024 * 1024;

const roomsFrom = new RateLimit('SVOYAK_ROOMS_PER_HOUR', HOUR_MS);
const packsFrom = new RateLimit('SVOYAK_UPLOADS_PER_HOUR', HOUR_MS);
const soundsFrom = new RateLimit('SVOYAK_SOUNDS_PER_HOUR', HOUR_MS);

/** Why the server will not take something right now (D-163): too many from this address
 *  (429), or the server itself is full (503). */
export interface Refusal {
  status: 429 | 503;
  message: string;
}

const TOO_MANY: Refusal = {
  status: 429,
  message: 'Too many from this address for now. Try again later.',
};
const FULL: Refusal = { status: 503, message: 'The server is full for now. Try again later.' };
const CLOSED: Refusal = {
  status: 503,
  message: 'The server is not taking new games for now. Try again later.',
};

/** A refusal, counted for the stats page (D-164). */
function refused(refusal: Refusal): Refusal {
  count('refused');
  return refusal;
}

/** Free space on the disk the server keeps its data on; unknown counts as plenty. */
function freeDiskMb(): number {
  try {
    const disk = statfsSync(dataDir());
    return (disk.bavail * disk.bsize) / BYTES_PER_MB;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/** Whether a new room may be opened, with `rooms` already on the server. */
export function refuseRoom(address: string, rooms: number): Refusal | null {
  if (takesNoNewcomers()) return refused(CLOSED);
  if (rooms >= limitOf('SVOYAK_MAX_ROOMS')) return refused(FULL);
  return roomsFrom.take(address) ? null : refused(TOO_MANY);
}

/** Whether a pack may be uploaded: the disk keeps its reserve, the address its allowance. */
export function refusePackUpload(address: string): Refusal | null {
  if (takesNoNewcomers()) return refused(CLOSED);
  // A reserve switched off reads as unlimited, which here means no reserve at all.
  const reserveMb = limitOf('SVOYAK_MIN_FREE_DISK_MB');
  if (Number.isFinite(reserveMb) && freeDiskMb() < reserveMb) return refused(FULL);
  return packsFrom.take(address) ? null : refused(TOO_MANY);
}

export function refuseSoundUpload(address: string): Refusal | null {
  return soundsFrom.take(address) ? null : refused(TOO_MANY);
}
