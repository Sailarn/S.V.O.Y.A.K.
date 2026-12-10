import { t } from '../support/i18n.ts';
import { cell, expectScore, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('a number answer is judged by the game: off by more than the margin is wrong, within it right', async ({
  browser,
}) => {
  const { host, oksana, petro, tv } = await seatTable(browser);
  const buzz = (page: typeof oksana.page) =>
    page.getByRole('button', { name: t('board.buzz.armed') });
  const answer = async (page: typeof oksana.page, value: string) => {
    await page.getByLabel(t('board.write.label')).fill(value);
    await page.getByRole('button', { name: t('board.write.send') }).click();
  };
  await cell(oksana.page, 'Числа', 100).click();
  await next(host);
  await next(host);

  await buzz(petro.page).click();
  await answer(petro.page, '1920');
  await expectScore(tv.page, 'Петро', -100);
  await expect(tv.page.getByRole('region', { name: t('board.number.guesses') })).toContainText(
    '1920',
  );
  // The buzzers open again for whoever is left.
  await expect(async () => {
    if ((await buzz(oksana.page).isVisible()) && (await buzz(oksana.page).isEnabled())) return;
    await host.page
      .getByRole('button', { name: t('board.next'), exact: true })
      .click({ timeout: 1_000 });
    throw new Error('not armed yet');
  }).toPass({ timeout: 15_000 });
  await buzz(oksana.page).click();
  await answer(oksana.page, '1913');

  await expectScore(tv.page, 'Оксана', 100);
});
