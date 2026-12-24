import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

/** The test server and app run on ports of their own, beside `pnpm dev`. A run in another
 *  slot (`SVOYAK_E2E_SLOT`, 0 to 9) has its own ports, data and results, so parts of the suite
 *  can run side by side on one computer. */
const SLOT = Number(process.env.SVOYAK_E2E_SLOT ?? 0);
const SERVER_PORT = 7788 + SLOT;
const APP_PORT = 5174 + SLOT;
/** A data folder of the run's own, emptied as its server starts. */
export const DATA_DIR = join(tmpdir(), `svoyak-e2e-${SLOT}`);

const repo = join(import.meta.dirname, '..', '..');
/** The screenshot set runs where its pictures were taken: a Mac, never CI. */
const VISUAL = process.platform === 'darwin' && !process.env.CI;

export default defineConfig({
  testDir: 'tests',
  outputDir: `test-results/slot-${SLOT}`,
  globalSetup: './support/globalSetup.ts',
  // A whole table of browsers plays each test; one test at a time keeps them honest.
  workers: 1,
  timeout: 60_000,
  // On CI a failure is also marked on its line in GitHub, and a stray `test.only` fails the run.
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  forbidOnly: Boolean(process.env.CI),
  // A hung run stops with its report at 15 minutes, before the CI job's own limit kills it.
  ...(process.env.CI ? { globalTimeout: 15 * 60_000 } : {}),
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    trace: 'retain-on-failure',
  },
  // The screenshot set (`@visual`): still pictures, a hair of smoothing allowed.
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01 },
  },
  projects: [
    // Every test, in Chromium.
    { name: 'chromium', grepInvert: /@visual/, use: { browserName: 'chromium' } },
    // The smoke tests again in WebKit, Safari's engine and most phones at a table: the whole
    // table, phone included, plays in it. With them the phone's own checks (`@phone`), those
    // that need nothing only Chromium has (its DevTools protocol, its fake camera).
    // The pack editor is for Chrome on a computer, so its test stays out.
    {
      name: 'webkit',
      grep: /@smoke|@phone/,
      testIgnore: 'editor.spec.ts',
      use: { browserName: 'webkit' },
    },
    // The screenshot set, on a Mac only: its pictures are a Mac's (`pnpm e2e:visual`).
    ...(VISUAL
      ? [
          { name: 'visual-chromium', grep: /@visual/, use: { browserName: 'chromium' as const } },
          { name: 'visual-webkit', grep: /@visual/, use: { browserName: 'webkit' as const } },
        ]
      : []),
  ],
  webServer: [
    {
      // The data folder is emptied here, by the server's own start: Playwright starts its
      // servers before `globalSetup`, and a server that has read the last run's rooms keeps
      // them in memory however the folder is emptied after.
      command: `rm -rf '${DATA_DIR}' && pnpm --filter @svoyak/server exec tsx src/main.ts`,
      cwd: repo,
      url: `http://127.0.0.1:${SERVER_PORT}/api/health`,
      reuseExistingServer: false,
      env: {
        PORT: String(SERVER_PORT),
        SVOYAK_DATA_DIR: DATA_DIR,
        // The tests' stand-in internet is on this machine.
        SVOYAK_LINKS_PRIVATE: 'allow',
        // The diagnostics log on, as on a hosted server: every run goes through it, and a
        // test reads it back (pressLog.spec.ts).
        SVOYAK_DIAGNOSTICS: '1',
        // A dropped player pauses the game well inside an expect's 10 s, not after a real
        // table's minute; a phone's reload, slow as it is on a CI runner, never counts as one.
        SVOYAK_AWAY_GRACE_SECONDS: '5',
        // A run opens dozens of rooms and uploads from one address in minutes; the limits
        // a public server keeps (D-163) are the unit tests' to check.
        SVOYAK_ROOMS_PER_HOUR: '0',
        SVOYAK_UPLOADS_PER_HOUR: '0',
        SVOYAK_SOUNDS_PER_HOUR: '0',
        SVOYAK_MEDIA_FETCHES_PER_HOUR: '0',
        SVOYAK_CONVERTS_PER_HOUR: '0',
        SVOYAK_CONNECTIONS_PER_ADDRESS: '0',
      },
    },
    {
      command: `pnpm --filter @svoyak/client exec vite --port ${APP_PORT} --strictPort`,
      cwd: repo,
      url: `http://localhost:${APP_PORT}`,
      reuseExistingServer: false,
      // Vite's proxy reports every socket a closing browser drops; those are not failures.
      stderr: 'ignore',
      env: { SVOYAK_SERVER: `http://127.0.0.1:${SERVER_PORT}` },
    },
  ],
});
