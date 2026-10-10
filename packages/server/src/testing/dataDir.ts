import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A test file that sets its own directory replaces this one; none ever falls back to the
// author's real games and packs.
process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-test-'));
