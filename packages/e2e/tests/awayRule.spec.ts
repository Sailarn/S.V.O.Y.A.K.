import type { Page } from '@playwright/test';
import { t } from '../support/i18n.ts';
import { cell, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** The phone shows another app, or comes back to the game: what the page tells the server. */
async function showsAnotherApp(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((isHidden) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (isHidden ? 'hidden' : 'visible'),
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

// Past the server's 5-second grace, well before halfway through a 25-second think time.
const GONE_MS = 6_000;
// Back and gone again, until past halfway (12.5 s after the buzzers opened).
const UNTIL_HALFWAY_MS = 7_000;

test('@phone a player away during a question is held when back by halfway, and passed for good when not', async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser);
  const { page } = phonePlayer;
  await cell(desktopPlayer.page, 'Content', 100).click();
  await next(desktopHost);
  await next(desktopHost);
  await expect(
    page.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
  ).toBeVisible();

  await showsAnotherApp(page, true);
  await page.waitForTimeout(GONE_MS);
  await showsAnotherApp(page, false);

  await expect(page.getByRole('button', { name: t('board.buzz.back') })).toBeVisible();
  await expect(
    page.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
  ).toBeVisible();

  await showsAnotherApp(page, true);
  await page.waitForTimeout(UNTIL_HALFWAY_MS);
  await showsAnotherApp(page, false);

  await expect(page.getByRole('button', { name: t('board.buzz.away') })).toBeVisible();
  await page.waitForTimeout(1_000);
  await expect(page.getByRole('button', { name: t('board.buzz.away') })).toBeVisible();
});
