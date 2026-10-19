import { test as base } from '@playwright/test';
import { closeEveryone } from './table.ts';

/** Playwright's `test`, with every browser a test opened for its people closed after it. A
 *  table is up to five browsers with live sockets and media; left open, a run of forty tests
 *  piles them up until a small CI machine stalls. */
export const test = base.extend<{ closesPeople: undefined }>({
  closesPeople: [
    async ({ browserName: _ }, use) => {
      await use(undefined);
      await closeEveryone();
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
