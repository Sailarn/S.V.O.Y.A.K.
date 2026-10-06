import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { JoinRefusedReason, Role } from '@svoyak/protocol';
import { dataDir } from '../storage/paths.ts';

/** One join the server refused, as it is kept for looking into later (D-107): a phone that
 *  could not get back in is a case to read afterwards, not to guess at. */
export interface RefusedJoin {
  roomId: string;
  role: Role;
  name: string;
  reason: JoinRefusedReason;
  /** The browser sent a token — it had been in a room before. */
  tokenGiven: boolean;
  /** That token was a member of this room. */
  tokenKnown: boolean;
}

function logFile(): string {
  return join(dataDir(), 'logs', 'joins.log');
}

/** Adds one line to the log of refused joins, in the data folder. A log that cannot be
 *  written is no reason to fail the person asking. */
export function logRefusedJoin(refused: RefusedJoin): void {
  const line = `${JSON.stringify({ at: new Date().toISOString(), ...refused })}\n`;
  void mkdir(join(dataDir(), 'logs'), { recursive: true })
    .then(() => appendFile(logFile(), line))
    .catch(() => undefined);
}
