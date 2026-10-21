import { t } from '../support/i18n.ts';
import { cell, expectScore, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('a player judged wrong appeals, the table votes the answer right, and the score turns round, as in SIGame', async ({
  browser,
}) => {
  const { host, oksana, petro, tv } = await seatTable(browser);
  await cell(oksana.page, 'Вміст', 100).click();
  await next(host);
  // The question up before the next «Далі»: pressed too soon, on a slow machine, it repeats the
  // step before instead of opening the buzzers.
  await expect(petro.page.getByText('Скільки буде 2 + 2?', { exact: false })).toBeVisible();
  await next(host);
  await petro.page.getByRole('button', { name: t('board.buzz.armed') }).click();
  await host.page.getByRole('button', { name: t('board.judge.rejectAndClose') }).click();
  await expectScore(tv.page, 'Петро', -100);

  await petro.page.getByRole('button', { name: t('appeal.mine') }).click();

  await expect(tv.page.getByText(t('appeal.claimMine', { by: 'Петро' }))).toBeVisible();
  await oksana.page.getByRole('button', { name: t('appeal.voteRight'), exact: true }).click();
  await expectScore(tv.page, 'Петро', 100);
  await expect(tv.page.getByText(t('appeal.claimMine', { by: 'Петро' }))).toHaveCount(0);
});
