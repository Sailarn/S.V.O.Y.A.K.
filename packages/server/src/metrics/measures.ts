import { type IntervalHistogram, monitorEventLoopDelay } from 'node:perf_hooks';

/** The units and measuring the stats page and the history share (D-164, D-165). */

export const MINUTE_MS = 60_000;
const BYTES_PER_MB = 1024 * 1024;
const NS_PER_MS = 1e6;
/** How finely the server's delay is measured; the timer's own tick, taken back off. */
const RESOLUTION_MS = 10;

export function megabytes(bytes: number): number {
  return Math.round(bytes / BYTES_PER_MB);
}

/** Megabytes to one decimal, for what a game sent. */
export function tenthsOfMegabytes(bytes: number): number {
  return Math.round((bytes / BYTES_PER_MB) * 10) / 10;
}

/** How long the server keeps a message waiting while it is busy with something else — what
 *  it adds to everyone's round trip. Measured from the call on. */
export function startWaitMonitor(): IntervalHistogram {
  const waits = monitorEventLoopDelay({ resolution: RESOLUTION_MS });
  waits.enable();
  return waits;
}

/** A measured delay without the measuring timer's own tick, in whole ms. */
export function waitedMs(nanoseconds: number): number {
  return Math.max(0, Math.round(nanoseconds / NS_PER_MS - RESOLUTION_MS));
}
