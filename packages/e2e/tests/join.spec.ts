import { TEST_PACK } from '../support/globalSetup.ts';
import { t } from '../support/i18n.ts';
import { createGame, person, seat, seatTable } from '../support/table.ts';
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

test('«My games» is always in the menu, and brings back a game taken off it', async ({
  browser,
}) => {
  const newcomer = await person(browser, 'Newcomer', 'phone');
  await newcomer.page.goto('/');
  await expect(newcomer.page.getByRole('button', { name: t('myGames.title') })).toBeDisabled();
  const { desktopPlayer } = await seatTable(browser);
  const { page } = desktopPlayer;
  await page.goto('/');

  await page.getByRole('button', { name: t('continue.forget') }).click();
  await expect(page.getByText(t('continue.title'))).toHaveCount(0);
  await page.getByRole('button', { name: t('myGames.title') }).click();
  await page.getByRole('button', { name: new RegExp(t('myGames.stage.playing')) }).click();

  await expect(seat(page, 'DesktopPlayer')).toBeVisible();
});
