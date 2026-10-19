import { createGame, person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('a new game shows up on an open join screen by itself', async ({ browser }) => {
  const name = `Гра ${Date.now()}`;
  const guest = await person(browser, 'Гість', 'phone');
  const host = await person(browser, 'Ведучий', 'desktop');
  await guest.page.goto('/join');
  await expect(guest.page.getByText(name)).toHaveCount(0);

  await createGame(host, name);

  // The screen never asks again on its own: only the server's word can bring the game in.
  await expect(guest.page.getByText(name)).toBeVisible();
});
