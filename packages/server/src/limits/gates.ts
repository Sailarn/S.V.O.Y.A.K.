import { statfsSync } from 'node:fs';
import { takesNoNewcomers } from '../control/service.ts';
import { count } from '../metrics/days.ts';
import { dataDir } from '../storage/paths.ts';
import { RateLimit } from './rateLimit.ts';
import { limitOf } from './settings.ts';
import { Slots } from './slots.ts';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const BYTES_PER_MB = 1024 * 1024;

const roomsFrom = new RateLimit('SVOYAK_ROOMS_PER_HOUR', HOUR_MS);
const packsFrom = new RateLimit('SVOYAK_UPLOADS_PER_HOUR', HOUR_MS);
const soundsFrom = new RateLimit('SVOYAK_SOUNDS_PER_HOUR', HOUR_MS);
const fetchesFrom = new RateLimit('SVOYAK_MEDIA_FETCHES_PER_HOUR', HOUR_MS);
const fetchedMbFrom = new RateLimit('SVOYAK_MEDIA_FETCH_MB_PER_HOUR', HOUR_MS);
const fetchedMbInAll = new RateLimit('SVOYAK_MEDIA_FETCH_MB_PER_DAY', DAY_MS);
const convertsFrom = new RateLimit('SVOYAK_CONVERTS_PER_HOUR', HOUR_MS);

/** The editor's media helper runs on the machine the games run on (D-187): a few downloads at
 *  once, one conversion at a time, and the rest wait their turn. */
const fetching = new Slots({ perKey: 2, inAll: 4 });
const converting = new Slots({ perKey: 1, inAll: 1 });
/** The whole server's download budget is one key. */
const SERVER = 'server';

/** Why the server will not take something right now (D-163): too many from this address
 *  (429), or the server itself is full (503) — or busy, to be asked again after a while. */
export interface Refusal {
  status: 429 | 503;
  message: string;
  retryAfterSeconds?: number;
}

const TOO_MANY: Refusal = {
  status: 429,
  message: 'Too many from this address for now. Try again later.',
};
const FULL: Refusal = { status: 503, message: 'The server is full for now. Try again later.' };
const BUSY: Refusal = {
  status: 503,
  message: 'The media helper is busy. Try again in a moment.',
  retryAfterSeconds: 3,
};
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

/** A turn of the media helper: given back once the work is done, whatever happened. */
export type Turn = { ok: true; release: () => void } | { ok: false; refusal: Refusal };

function turnOf(release: (() => void) | null, spend: () => void): Turn {
  if (!release) return { ok: false, refusal: refused(BUSY) };
  spend();
  return { ok: true, release };
}

/** Whether the editor may download a link now: the address's hourly count and data, the
 *  server's daily data, then a free slot. */
export function takeFetchTurn(address: string): Turn {
  if (!fetchesFrom.has(address) || !fetchedMbFrom.has(address)) {
    return { ok: false, refusal: refused(TOO_MANY) };
  }
  if (!fetchedMbInAll.has(SERVER)) return { ok: false, refusal: refused(FULL) };
  return turnOf(fetching.take(address), () => fetchesFrom.take(address));
}

/** What a download came to, counted once it has. */
export function countFetched(address: string, bytes: number): void {
  const megabytes = bytes / BYTES_PER_MB;
  fetchedMbFrom.spend(address, megabytes);
  fetchedMbInAll.spend(SERVER, megabytes);
}

/** Whether the editor may convert a file now: the address's hourly count, then the one slot. */
export function takeConvertTurn(address: string): Turn {
  if (!convertsFrom.has(address)) return { ok: false, refusal: refused(TOO_MANY) };
  return turnOf(converting.take(address), () => convertsFrom.take(address));
}
