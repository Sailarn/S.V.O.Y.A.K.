import { readFileSync } from 'node:fs';

const NETWORK_COUNTS = '/proc/net/dev';
/** In `/proc/net/dev`, after the interface name: bytes received first, then seven more
 *  received counts, then bytes sent. */
const RECEIVED_BYTES_COLUMN = 0;
const SENT_BYTES_COLUMN = 8;

/** One column summed over every network card but the loopback, from the text of
 *  `/proc/net/dev`. */
function columnOf(table: string, column: number): number {
  return table
    .split('\n')
    .map((line) => line.split(':'))
    .filter(([name, numbers]) => numbers !== undefined && name?.trim() !== 'lo')
    .map(([, numbers]) => Number((numbers ?? '').trim().split(/\s+/)[column]))
    .filter((bytes) => Number.isFinite(bytes))
    .reduce((sum, bytes) => sum + bytes, 0);
}

/** Bytes sent since the machine started. */
export function sentBytesOf(table: string): number {
  return columnOf(table, SENT_BYTES_COLUMN);
}

/** Bytes received since the machine started. */
export function receivedBytesOf(table: string): number {
  return columnOf(table, RECEIVED_BYTES_COLUMN);
}

function readCounts(): string | null {
  try {
    return readFileSync(NETWORK_COUNTS, 'utf8');
  } catch {
    return null;
  }
}

/** What this machine has sent out, as Linux counts it; null anywhere else, such as a Mac. */
export function machineSentBytes(): number | null {
  const table = readCounts();
  return table === null ? null : sentBytesOf(table);
}

/** What this machine has taken in, as Linux counts it; null anywhere else. */
export function machineReceivedBytes(): number | null {
  const table = readCounts();
  return table === null ? null : receivedBytesOf(table);
}
