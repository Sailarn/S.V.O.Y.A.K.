import { t } from '../support/i18n.ts';
import { cell, expectScore, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('a player judged wrong appeals, the table votes the answer right, and the score turns round, as in SIGame', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
  await cell(desktopPlayer.page, 'Content', 100).click();
  await next(desktopHost);
  // The question up before the next «Next»: pressed too soon, on a slow machine, it repeats the
  // step before instead of opening the buzzers.
  await expect(phonePlayer.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
  await next(desktopHost);
  await phonePlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true }).click();
  await desktopHost.page.getByRole('button', { name: t('board.judge.rejectAndClose') }).click();
  await expectScore(desktopWatcher.page, 'PhonePlayer', -100);

  await phonePlayer.page.getByRole('button', { name: t('appeal.mine') }).click();

  await expect(
    desktopWatcher.page.getByText(t('appeal.claimMine', { by: 'PhonePlayer' })),
  ).toBeVisible();
  await desktopPlayer.page
    .getByRole('button', { name: t('appeal.voteRight'), exact: true })
    .click();
  await expectScore(desktopWatcher.page, 'PhonePlayer', 100);
  await expect(
    desktopWatcher.page.getByText(t('appeal.claimMine', { by: 'PhonePlayer' })),
  ).toHaveCount(0);
});
