import { nameThisBrowser } from '@/lib/diagnostics/browserCookie';
import { startReporter } from '@/lib/diagnostics/reporter';
import { connection } from '@/net/connection';

/** This screen's reports to the server's diagnostics log (D-137), for the life of the page,
 *  and the cookie that names its browser there.
 *  A debugging aid beside the game, taken out with this folder and the line that calls it;
 *  a server with the log off drops what it is sent. Returns what stops it. */
export function installDiagnostics(): () => void {
  nameThisBrowser(document);
  return startReporter(connection, document).stop;
}
