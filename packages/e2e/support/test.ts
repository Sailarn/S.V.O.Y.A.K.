import { test as base } from '@playwright/test';
import { withoutBlurInWebKit } from './noBlur.ts';
import { closeEveryone } from './table.ts';

/** Playwright's `test`, with WebKit's blur off (see `noBlur.ts`) and every browser a test
 *  opened for its people closed after it. A
 *  table is up to five browsers with live sockets and media; left open, a run of forty tests
 *  piles them up until a small CI machine stalls. */
export const test = base.extend<{ closesPeople: undefined }>({
  context: async ({ context }, use) => {
    await withoutBlurInWebKit(context);
    await use(context);
  },
  closesPeople: [
    async ({ browserName: _ }, use) => {
      await use(undefined);
      await closeEveryone();
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
