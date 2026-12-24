import { execFileSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SOURCES = join(import.meta.dirname, '..', '..', '..', 'fixtures');
/** The packs are built apart for each slot (`playwright.config.ts`), so two runs side by side
 *  never write the same file. */
const PACKS = join(tmpdir(), `svoyak-e2e-packs-${process.env.SVOYAK_E2E_SLOT ?? 0}`);

/** The test pack: every question type the game plays, with its own media. */
export const TEST_PACK = join(PACKS, 'test-pack', 'svoyak-test.siq');

/** The short pack: two short rounds and a final, text only, for a whole game. */
export const SHORT_PACK = join(PACKS, 'short-pack', 'svoyak-short.siq');

/** Before a run: the test packs built from their sources. (The last run's rooms and packs are
 *  cleared by the server's own start, in `playwright.config.ts`.) */
export default function globalSetup(): void {
  for (const pack of ['test-pack', 'short-pack']) {
    cpSync(join(SOURCES, pack), join(PACKS, pack), { recursive: true });
    execFileSync(join(PACKS, pack, 'build.sh'));
  }
}
