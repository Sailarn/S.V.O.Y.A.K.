import { t } from '../support/i18n.ts';
import { cell, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** The game screen's own part of the app: without it the room cannot be drawn. */
const GAME_PART = /\/screens\/game\/GameScreen/;

test('a page that breaks says so, and a reload brings the player back to their seat', async ({
  browser,
}) => {
  const { page } = (await seatTable(browser)).phonePlayer;
  await page.route(GAME_PART, (route) => route.abort());

  await page.reload();
  await expect(page.getByRole('heading', { name: t('crash.title') })).toBeVisible();
  await page.unroute(GAME_PART);
  await page.getByRole('button', { name: t('crash.reload') }).click();

  await expect(page.getByRole('button', { name: t('lobby.leave') })).toBeVisible();
  await expect(cell(page, 'Content', 100)).toBeVisible();
});

test('a page that breaks every time is left through the menu', async ({ browser }) => {
  const { page } = (await seatTable(browser)).desktopPlayer;
  await page.route(GAME_PART, (route) => route.abort());

  await page.reload();
  await page.getByRole('button', { name: t('crash.toMenu') }).click();

  await expect(page.getByRole('button', { name: t('menu.newGame') })).toBeVisible();
});
