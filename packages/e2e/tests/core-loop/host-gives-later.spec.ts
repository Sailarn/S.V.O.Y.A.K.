import { t } from '../../support/i18n.ts';
import { cell, expectScore, next, openBuzzers, seatTable, toAnswer } from '../../support/table.ts';
import { expect, test } from '../../support/test.ts';

test.describe('the core game loop', () => {
  test('a question the host ends early is given to a player later; the turn to pick stays', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
    const award = desktopHost.page.getByRole('button', { name: t('feed.award.open') });

    // 1. DesktopPlayer picks Content 100; the host opens the buzzers, then ends the question.
    await cell(desktopPlayer.page, 'Content', 100).click();
    await openBuzzers(desktopHost, 'What is 2 + 2?');
    await expect(
      phonePlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
    ).toBeEnabled();
    await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();
    await expect(award).toHaveCount(0);
    // One click on «Next» ends nothing while they can still press: it asks to be held.
    await next(desktopHost);
    await expect(desktopHost.page.getByText(t('hold.hint'))).toBeVisible();
    await expect(
      phonePlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
    ).toBeEnabled();
    await toAnswer(desktopHost);
    await expect(
      desktopHost.page.getByText(t('feed.unscored.skipped', { theme: 'Content', price: 100 })),
    ).toBeVisible();

    // 2. Back on the board, the host gives it to PhonePlayer from its heading.
    await next(desktopHost);
    await expect(cell(desktopPlayer.page, 'Content', 200)).toBeVisible();
    await award.click();
    const card = desktopHost.page.getByRole('dialog');
    await expect(card.getByRole('button', { name: t('feed.award.apply') })).toBeDisabled();
    await card.getByRole('button', { name: 'PhonePlayer', exact: true }).click();
    await card.getByRole('button', { name: t('feed.award.apply') }).click();
    for (const { page } of [desktopHost, desktopPlayer, desktopWatcher]) {
      await expectScore(page, 'PhonePlayer', 100);
      await expectScore(page, 'DesktopPlayer', 0);
    }

    // 3. A player sees the line, and nothing to give or change points with.
    await desktopPlayer.page.getByRole('button', { name: t('chat.title') }).click();
    await expect(
      desktopPlayer.page.getByText(t('feed.verdict', { subject: 'PhonePlayer', change: '+100' })),
    ).toBeVisible();
    await expect(
      desktopPlayer.page.getByRole('button', { name: t('feed.award.open') }),
    ).toHaveCount(0);

    // 4. The turn to pick is still DesktopPlayer's.
    await expect(
      phonePlayer.page.getByText(t('board.turn.theirs.pick', { name: 'DesktopPlayer' })),
    ).toBeVisible();
    await cell(desktopPlayer.page, 'Content', 200).click();
    await expect(cell(desktopPlayer.page, 'Content', 200)).toHaveCount(0);
  });
});
