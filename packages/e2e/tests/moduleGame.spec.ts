import { t } from '../support/i18n.ts';
import { CLOSEST_NUMBER, modulePack } from '../support/modulePack.ts';
import { cell, expectScore, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const REF = CLOSEST_NUMBER.ref;

test('a module cell plays in a real game: named on its card, its stage on every screen, the points the host accepts', async ({
  browser,
}) => {
  const { host, oksana, petro, tv } = await seatTable(browser, modulePack(CLOSEST_NUMBER));

  await cell(oksana.page, 'Числа', 100).click();
  await expect(tv.page.getByText('Найближче число')).toBeVisible();
  await next(host);

  // The stage is the module's, on the TV as on every screen; the answer field is the game's.
  const stage = tv.page.frameLocator(`iframe[title="${REF}"]`);
  await expect(stage.getByText('Висота Говерли, м?')).toBeVisible();
  await oksana.page.getByLabel(t('board.write.label')).fill('2000');
  await oksana.page.getByRole('button', { name: t('board.write.send') }).click();
  await petro.page.getByLabel(t('board.write.label')).fill('1500');
  await petro.page.getByRole('button', { name: t('board.write.send') }).click();

  // Both guessed: the module finishes and proposes; the points move once the host accepts.
  await expect(stage.getByText('2061')).toBeVisible();
  await expect(host.page.getByText(t('module.proposal'))).toBeVisible();
  await expectScore(tv.page, 'Оксана', 0);
  await host.page.getByRole('button', { name: t('module.accept') }).click();

  await expectScore(tv.page, 'Оксана', 100);
  await expectScore(tv.page, 'Петро', 0);
  await next(host);
  await expect(cell(tv.page, 'Числа', 100)).toHaveCount(0);
});
