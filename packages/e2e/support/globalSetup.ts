import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR } from '../playwright.config.ts';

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

/** Before a run: the test pack built from its sources, and no rooms or packs left from the
 *  last one. */
export default function globalSetup(): void {
  rmSync(DATA_DIR, { recursive: true, force: true });
  execFileSync(join(TEST_PACK, '..', 'build.sh'));
}
