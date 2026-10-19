import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

/** Where the test pack is built: every question type the game plays, with its own media. */
export const TEST_PACK = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'fixtures',
  'test-pack',
  'svoyak-test.siq',
);

/** Before a run: the test pack built from its sources. (The last run's rooms and packs are
 *  cleared by the server's own start, in `playwright.config.ts`.) */
export default function globalSetup(): void {
  execFileSync(join(TEST_PACK, '..', 'build.sh'));
}
