import { createGame, join, person, seat, startGame } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** Where Playwright's test agents start: a game of the test pack on its board, with a player
 *  and a watcher at desks and a player on a phone already in. The agent drives the host's
 *  screen; the test server hands it the page opened last, so the host's is opened last. */
test('seed', async ({ browser }) => {
  const desktopPlayer = await person(browser, 'DesktopPlayer', 'desktop');
  const phonePlayer = await person(browser, 'PhonePlayer', 'phone');
  const desktopWatcher = await person(browser, 'DesktopWatcher', 'desktop');
  const desktopHost = await person(browser, 'DesktopHost', 'desktop');

  const link = await createGame(desktopHost, 'Seed');
  await join(desktopPlayer, link, 'player');
  await join(phonePlayer, link, 'player');
  await join(desktopWatcher, link, 'watcher');
  await expect(seat(desktopHost.page, 'DesktopPlayer')).toBeVisible();
  await expect(seat(desktopHost.page, 'PhonePlayer')).toBeVisible();

  await startGame(desktopHost, 'DesktopPlayer');
});
