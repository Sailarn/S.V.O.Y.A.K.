import { expect, test } from '@playwright/test';
import { createGame, person } from '../support/table.ts';

test('a new game shows up on an open join screen by itself', async ({ browser }) => {
  const guest = await person(browser, 'Гість', 'phone');
  const host = await person(browser, 'Ведучий', 'desktop');
  await guest.page.goto('/join');
  await expect(guest.page.getByText('Гра в середу')).toHaveCount(0);

  await createGame(host, 'Гра в середу');

  // Well inside the old five-second poll: the server says the list changed.
  await expect(guest.page.getByText('Гра в середу')).toBeVisible({ timeout: 4_000 });
});
