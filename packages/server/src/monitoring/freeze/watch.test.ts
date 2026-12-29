import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { freezeLimitMs, takeFreezeNote } from './watch.ts';

const workspace = mkdtempSync(join(tmpdir(), 'svoyak-freeze-'));
const LIMIT_MS = 500;

/** Runs a process of its own under the watcher: `work` is what it does. */
function run(work: string): Promise<{ signal: string | null; said: string }> {
  const code = `
    import { watchForFreeze } from ${JSON.stringify(new URL('./watch.ts', import.meta.url).href)};
    watchForFreeze(${LIMIT_MS});
    ${work}
  `;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], {
    env: { ...process.env, SVOYAK_DATA_DIR: workspace },
  });
  let said = '';
  child.stderr.on('data', (chunk) => {
    said += String(chunk);
  });
  return new Promise((resolve) =>
    child.once('close', (_code, signal) => resolve({ signal, said })),
  );
}

afterEach(() => {
  process.env.SVOYAK_FREEZE_LIMIT_SECONDS = '';
});

afterAll(() => {
  rmSync(workspace, { recursive: true, force: true });
});

describe('a server that hangs', () => {
  it('is ended, saying what it was doing, and the next start hears of it once', async () => {
    process.env.SVOYAK_DATA_DIR = workspace;

    const { signal, said } = await run(`
      function countForever() { for (;;); }
      setTimeout(countForever, 100);
    `);
    const heard = [takeFreezeNote(), takeFreezeNote()];

    expect(signal).toBe('SIGKILL');
    expect(said).toContain('countForever');
    expect(heard).toEqual([expect.stringContaining('countForever'), null]);
  });

  it('is ended even when stuck where it cannot be asked', async () => {
    const { signal, said } = await run(`
      import { execSync } from 'node:child_process';
      setTimeout(() => execSync('sleep 6'), 100);
    `);

    expect(signal).toBe('SIGKILL');
    expect(said).toContain('outside JavaScript');
    takeFreezeNote();
  });

  it('is left alone while it answers, and may stop when it likes', async () => {
    const { signal } = await run(`setTimeout(() => undefined, ${LIMIT_MS * 3});`);

    expect(signal).toBeNull();
    expect(existsSync(join(workspace, 'frozen.txt'))).toBe(false);
  });
});

describe('the limit', () => {
  it('is off unless it is set, in seconds', () => {
    const limits = ['', 'soon', '-1', '30'].map((value) => {
      process.env.SVOYAK_FREEZE_LIMIT_SECONDS = value;
      return freezeLimitMs();
    });

    expect(limits).toEqual([null, null, null, 30_000]);
  });
});
