import { TEST_PACK } from '../support/globalSetup.ts';
import { createGame, person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('a new public game shows up on an open join screen by itself', { tag: '@smoke' }, async ({
  browser,
}) => {
  const name = `Game ${Date.now()}`;
  const guest = await person(browser, 'Guest', 'phone');
  const host = await person(browser, 'DesktopHost', 'desktop');
  await guest.page.goto('/join');
  await expect(guest.page.getByText(name)).toHaveCount(0);

  await createGame(host, name, TEST_PACK, { listed: true });

  // The screen never asks again on its own: only the server's word can bring the game in.
  await expect(guest.page.getByText(name)).toBeVisible();
});
