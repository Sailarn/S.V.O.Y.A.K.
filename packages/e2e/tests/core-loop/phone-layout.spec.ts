import type { Locator, Page } from '@playwright/test';
import { t } from '../../support/i18n.ts';
import { cell, next, seatTable, verdictButton } from '../../support/table.ts';
import { expect, test } from '../../support/test.ts';

/** The page is no wider than the phone, and each control is whole on its screen, give or take
 *  a rounded pixel. */
async function expectFits(page: Page, ...controls: Locator[]): Promise<void> {
  for (const control of controls) await expect(control).toBeInViewport({ ratio: 0.99 });
  const wider = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(wider).toBeLessThanOrEqual(0);
}

test.describe('the core game loop', () => {
  test('@phone everything a player needs is on the phone’s screen at every moment of a question', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser);
    const { page } = phonePlayer;
    const button = (key: string) => page.getByRole('button', { name: t(key), exact: true });
    const buzz = button('board.buzz.armed');
    const pass = button('board.buzz.pass');

    // 1. The board, and the seats and chat in the "Panel" drawer.
    await expectFits(page, cell(page, 'Content', 100), button('lobby.panel'));
    await button('lobby.panel').click();
    await expectFits(
      page,
      page.getByText('DesktopPlayer', { exact: true }).last(),
      button('chat.title'),
    );
    await button('chat.title').click();
    await expectFits(page, page.getByPlaceholder(t('chat.placeholder')), button('chat.send'));
    await button('chat.collapse').click();
    await button('lobby.collapsePanel').click();

    // 2. The question, a press before the signal, and the lock it costs.
    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await expect(page.getByText('What is 2 + 2?', { exact: false })).toBeInViewport();
    const early = button('board.buzz.early');
    await expectFits(page, early, pass);
    await early.click();
    const locked = page.getByRole('button', { name: new RegExp(`^${t('board.buzz.penalty')}`) });
    await expectFits(page, locked);

    // 3. The buzzers open; PhonePlayer has the floor and types an answer.
    await next(desktopHost);
    await expect(buzz).toBeEnabled({ timeout: 10_000 });
    await expectFits(page, buzz, pass);
    await buzz.click();
    const field = page.getByRole('textbox', { name: t('board.write.label') });
    await expect(field).toBeEnabled();
    await field.fill('An answer as long as a player on a phone would ever care to type in');
    await expectFits(page, field, button('board.write.send'));
    await button('board.write.send').click();

    // 4. The verdict, then the answer with the appeal.
    await verdictButton(desktopHost.page, 'reject', 100).click();
    await expectFits(page, page.getByRole('button', { name: t('board.buzz.wrong') }));
    await next(desktopHost);
    await desktopPlayer.page
      .getByRole('button', { name: t('board.buzz.armed'), exact: true })
      .click();
    await verdictButton(desktopHost.page, 'reject', 100).click();
    await expectFits(page, page.getByText(t('board.reveal'), { exact: true }));
  });
});
