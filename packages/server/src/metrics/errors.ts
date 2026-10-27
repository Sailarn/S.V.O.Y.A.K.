import type { NotedError } from '@svoyak/protocol';
import { reportError } from '../monitoring/errorReports.ts';

/** How many of the latest errors the stats page shows. */
const ERRORS_KEPT = 20;

const latest: NotedError[] = [];
let total = 0;

/** An error the server survived (D-164): one handler failing never stops the game, so the
 *  stats page is where it shows. */
export function noteError(error: unknown, now = Date.now()): void {
  const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
  reportError(error);
  latest.unshift({ at: now, message });
  latest.splice(ERRORS_KEPT);
  total += 1;
}

/** The latest errors, newest first, and how many there have been since the start. */
export function recentErrors(): { total: number; latest: NotedError[] } {
  return { total, latest: [...latest] };
}
