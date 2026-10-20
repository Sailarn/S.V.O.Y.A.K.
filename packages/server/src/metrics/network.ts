import { readFileSync } from 'node:fs';

const NETWORK_COUNTS = '/proc/net/dev';
/** In `/proc/net/dev`, after the interface name: eight received counts, then bytes sent. */
const SENT_BYTES_COLUMN = 8;

/** Bytes every network card but the loopback has sent since the machine started, from the
 *  text of `/proc/net/dev`. */
export function sentBytesOf(table: string): number {
  return table
    .split('\n')
    .map((line) => line.split(':'))
    .filter(([name, numbers]) => numbers !== undefined && name?.trim() !== 'lo')
    .map(([, numbers]) => Number((numbers ?? '').trim().split(/\s+/)[SENT_BYTES_COLUMN]))
    .filter((bytes) => Number.isFinite(bytes))
    .reduce((sum, bytes) => sum + bytes, 0);
}

/** What this machine has sent out, as Linux counts it; null anywhere else, such as a Mac. */
export function machineSentBytes(): number | null {
  try {
    return sentBytesOf(readFileSync(NETWORK_COUNTS, 'utf8'));
  } catch {
    return null;
  }
}
