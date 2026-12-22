import { defineConfig } from '@playwright/test';

/** The hosted server, or `SVOYAK_LIVE_URL`: the daily check runs against it, never a local one. */
const LIVE_URL = process.env.SVOYAK_LIVE_URL ?? 'https://svoyak-game.duckdns.org';

/** The live check: a short look at the hosted app in a desk's and a phone's browser. It opens
 *  no game and changes nothing; the bot game beside it in the workflow plays the game itself. */
export default defineConfig({
  testDir: 'live',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: LIVE_URL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desk', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    {
      name: 'phone',
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
