import { realpathSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const RELEASES_FOLDER = 'releases';

/** The release this process runs, as the deploy named its folder (`<date>-<time>-<commit>`)
 *  — `/opt/svoyak/releases/<release>/packages/server`; null when run from a checkout. */
export function runningRelease(): string | null {
  try {
    const releaseFolder = dirname(dirname(realpathSync(process.cwd())));
    return basename(dirname(releaseFolder)) === RELEASES_FOLDER ? basename(releaseFolder) : null;
  } catch {
    return null;
  }
}
